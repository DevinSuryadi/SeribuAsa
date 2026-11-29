"""Families a donor's own pooled donations paid for, with privacy-limited profiles.

Attribution follows the funding ledger: a donor sees a family only when one of
their successful pooled donations has an active (reserved or spent) allocation on
that family's facility order. On shared orders the donor sees only their share,
so a donation that is fully used reveals exactly the families it paid for.
"""
from collections import defaultdict
from datetime import date, datetime, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.donation import Donation
from app.models.facility import (
    AidDistribution,
    AidDistributionItem,
    FacilityOrderReceipt,
    HealthFacility,
    OrderFundingAllocation,
    RecipientFamily,
)
from app.models.nutrition import FIESSurvey, NutritionMeasurement, PrenatalMeasurement
from app.models.product import Order, OrderItem, Product
from app.models.user import Child, VendorProfile
from app.services.impact_dashboard import ZERO, donation_cohort_filters
from app.services.pregnancy import gestational_age_weeks
from app.services.regions import REGENCIES
from app.utils.child_age import age_in_months
from app.utils.local_time import wib_today

FIES_HISTORY_LIMIT = 12
MEASUREMENT_LIMIT = 24


def mask_name(name: str | None) -> str:
    """Keep the first name and reduce the rest to initials: "Siti Aminah" -> "Siti A."."""
    parts = (name or "").split()
    if not parts:
        return "Tanpa nama"
    return " ".join([parts[0], *(f"{part[0].upper()}." for part in parts[1:])])


def _utc(value: datetime | None) -> datetime | None:
    return value.replace(tzinfo=timezone.utc) if value and value.tzinfo is None else value


def _money(value) -> Decimal:
    return Decimal(value).quantize(Decimal("0.01"))


def _donor_allocations(db: Session, donor_id: str, start: date | None, end: date, family_id: UUID | None = None):
    query = (
        db.query(OrderFundingAllocation, Donation, Order)
        .join(Donation, Donation.id == OrderFundingAllocation.donation_id)
        .join(Order, Order.id == OrderFundingAllocation.order_id)
        .filter(
            *donation_cohort_filters(start, end, donor_id),
            Donation.funding_flow == "pooled",
            OrderFundingAllocation.is_active.is_(True),
            OrderFundingAllocation.status.in_(("reserved", "spent")),
            Order.is_active.is_(True),
            Order.order_flow == "facility_delivery",
            Order.family_id.isnot(None),
        )
    )
    if family_id is not None:
        query = query.filter(Order.family_id == family_id)
    return query.order_by(Order.created_at, Donation.created_at).all()


def _deliveries(db: Session, order_ids: list) -> dict:
    """Active distribution and value of the items actually handed over, per order."""
    if not order_ids:
        return {}
    value = (
        db.query(
            AidDistributionItem.distribution_id,
            func.sum(AidDistributionItem.quantity * OrderItem.price).label("value"),
        )
        .join(OrderItem, OrderItem.id == AidDistributionItem.order_item_id)
        .filter(AidDistributionItem.is_active.is_(True), OrderItem.is_active.is_(True))
        .group_by(AidDistributionItem.distribution_id)
        .subquery()
    )
    rows = (
        db.query(AidDistribution, value.c.value)
        .outerjoin(value, value.c.distribution_id == AidDistribution.id)
        .filter(AidDistribution.order_id.in_(order_ids), AidDistribution.is_active.is_(True))
        .all()
    )
    return {distribution.order_id: (distribution, Decimal(delivered or 0)) for distribution, delivered in rows}


def _attributed(amount: Decimal, status: str, order: Order, delivered: Decimal | None) -> Decimal:
    """The donor's share of goods handed to the family, as in the impact dashboard."""
    if status != "spent" or not delivered or not order.total_amount:
        return ZERO
    return Decimal(amount) * min(delivered / Decimal(order.total_amount), Decimal("1"))


def _family_summaries(db: Session, rows) -> dict:
    orders = {order.id: order for _, _, order in rows}
    deliveries = _deliveries(db, list(orders))
    families = defaultdict(lambda: {
        "contributed": ZERO, "reserved": ZERO, "spent": ZERO, "distributed": ZERO,
        "orders": set(), "distributions": set(), "last_distributed_at": None,
    })
    for allocation, _, order in rows:
        summary = families[order.family_id]
        amount = Decimal(allocation.amount)
        summary["contributed"] += amount
        summary[allocation.status] += amount
        summary["orders"].add(order.id)
        distribution, delivered = deliveries.get(order.id, (None, None))
        summary["distributed"] += _attributed(amount, allocation.status, order, delivered)
        if distribution and allocation.status == "spent":
            summary["distributions"].add(distribution.id)
            last = summary["last_distributed_at"]
            if last is None or distribution.distributed_at > last:
                summary["last_distributed_at"] = distribution.distributed_at
    return families


def _stage(summary: dict) -> str:
    if summary["distributions"]:
        return "delivered"
    return "at_facility" if summary["spent"] > 0 else "in_progress"


def _latest_fies(db: Session, family_ids: list) -> dict:
    latest = {}
    if not family_ids:
        return latest
    surveys = (
        db.query(FIESSurvey)
        .filter(FIESSurvey.family_id.in_(family_ids), FIESSurvey.is_active.is_(True))
        .order_by(FIESSurvey.survey_date.desc(), FIESSurvey.created_at.desc())
        .all()
    )
    for survey in surveys:
        latest.setdefault(survey.family_id, survey)
    return latest


def _fies_payload(survey: FIESSurvey | None) -> dict | None:
    if survey is None:
        return None
    return {"score": survey.score, "classification": survey.classification, "survey_date": _utc(survey.survey_date)}


def _family_card(family: RecipientFamily, facility: HealthFacility, summary: dict, survey, children: list) -> dict:
    unborn = sum(1 for child in children if child.is_unborn)
    return {
        "id": str(family.id),
        "display_name": f"Keluarga {mask_name(family.head_name)}",
        "facility_name": facility.name,
        "regency_name": REGENCIES.get(facility.regency_code or "", {}).get("name"),
        "stage": _stage(summary),
        "latest_fies": _fies_payload(survey),
        "children": len(children) - unborn,
        "unborn_children": unborn,
        "contribution": {
            "contributed": _money(summary["contributed"]),
            "reserved": _money(summary["reserved"]),
            "spent": _money(summary["spent"]),
            "distributed": _money(summary["distributed"]),
            "orders": len(summary["orders"]),
            "distributions": len(summary["distributions"]),
            "last_distributed_at": _utc(summary["last_distributed_at"]),
        },
    }


def _families_with_children(db: Session, family_ids: list):
    records = (
        db.query(RecipientFamily, HealthFacility)
        .join(HealthFacility, HealthFacility.id == RecipientFamily.health_facility_id)
        .filter(RecipientFamily.id.in_(family_ids), RecipientFamily.is_active.is_(True))
        .all()
    ) if family_ids else []
    children = defaultdict(list)
    if records:
        for child in (
            db.query(Child)
            .filter(Child.family_id.in_([family.id for family, _ in records]), Child.is_active.is_(True))
            .order_by(Child.created_at)
            .all()
        ):
            children[child.family_id].append(child)
    return records, children


def donor_families(db: Session, donor_id: str, start: date | None, end: date) -> list[dict]:
    rows = _donor_allocations(db, donor_id, start, end)
    summaries = _family_summaries(db, rows)
    records, children = _families_with_children(db, list(summaries))
    latest = _latest_fies(db, [family.id for family, _ in records])
    cards = [
        _family_card(family, facility, summaries[family.id], latest.get(family.id), children[family.id])
        for family, facility in records
    ]
    # Families that most recently received the donor's aid come first.
    cards.sort(key=lambda card: (
        card["contribution"]["last_distributed_at"] is not None,
        card["contribution"]["last_distributed_at"] or datetime.min.replace(tzinfo=timezone.utc),
        card["contribution"]["contributed"],
    ), reverse=True)
    return cards


def _child_payload(child: Child, measurements: list, prenatal: list, today: date) -> dict:
    unborn = child.is_unborn
    growth = [
        {"measurement_date": m.measurement_date, "weight": m.weight, "height": m.height,
         "classification": m.classification}
        for m in measurements
    ]
    checks = [
        {"measurement_date": p.measurement_date, "gestational_age_weeks": p.gestational_age_weeks,
         "classification": p.classification}
        for p in prenatal
    ] if unborn else []
    latest = (checks or [None])[-1] if unborn else (growth or [None])[-1]
    return {
        "id": str(child.id),
        "display_name": "Calon bayi" if unborn else mask_name(child.full_name),
        "status": "unborn" if unborn else "born",
        "gender": child.gender.value if child.gender else None,
        "age_months": None if unborn else age_in_months(child.date_of_birth, today),
        "gestational_age_weeks": (
            gestational_age_weeks(child.last_menstrual_period, today)
            if unborn and child.last_menstrual_period else None
        ),
        "latest_classification": latest["classification"] if latest else None,
        "latest_checked_at": latest["measurement_date"] if latest else None,
        "measurements": growth,
        "prenatal_checks": checks,
    }


def _recent_ascending(query, date_column, limit: int) -> list:
    return list(reversed(query.order_by(date_column.desc()).limit(limit).all()))


def _redemptions(db: Session, rows) -> list[dict]:
    orders, funding = {}, defaultdict(list)
    for allocation, donation, order in rows:
        orders[order.id] = order
        funding[order.id].append((allocation, donation))
    order_ids = list(orders)
    deliveries = _deliveries(db, order_ids)
    receipts = {
        receipt.order_id: receipt
        for receipt in db.query(FacilityOrderReceipt).filter(
            FacilityOrderReceipt.order_id.in_(order_ids), FacilityOrderReceipt.is_active.is_(True),
        ).all()
    }
    vendors = dict(
        db.query(VendorProfile.user_id, VendorProfile.store_name)
        .filter(VendorProfile.user_id.in_({order.vendor_id for order in orders.values()}))
        .all()
    )
    distributed_qty = dict(
        db.query(AidDistributionItem.order_item_id, func.sum(AidDistributionItem.quantity))
        .join(AidDistribution, AidDistribution.id == AidDistributionItem.distribution_id)
        .filter(
            AidDistributionItem.order_id.in_(order_ids),
            AidDistributionItem.is_active.is_(True),
            AidDistribution.is_active.is_(True),
        )
        .group_by(AidDistributionItem.order_item_id)
        .all()
    )
    items = defaultdict(list)
    for item, product in (
        db.query(OrderItem, Product)
        .join(Product, Product.id == OrderItem.product_id)
        .filter(OrderItem.order_id.in_(order_ids), OrderItem.is_active.is_(True))
        .order_by(OrderItem.created_at)
        .all()
    ):
        items[item.order_id].append({
            "product_name": product.name,
            "unit": product.unit,
            "quantity": Decimal(item.quantity),
            "distributed_quantity": Decimal(distributed_qty.get(item.id) or 0),
        })

    history = []
    for order_id, order in orders.items():
        distribution, delivered = deliveries.get(order_id, (None, None))
        receipt = receipts.get(order_id)
        received = receipt is not None and receipt.status == "accepted"
        contributed = sum((Decimal(a.amount) for a, _ in funding[order_id]), ZERO)
        distributed = sum((_attributed(Decimal(a.amount), a.status, order, delivered) for a, _ in funding[order_id]), ZERO)
        stage = (
            "distributed" if distribution
            else "received" if received or order.status == "received"
            else "shipped" if order.status == "shipped"
            else "ordered"
        )
        total = Decimal(order.total_amount)
        history.append({
            "order_id": str(order_id),
            "ordered_at": _utc(order.created_at),
            "vendor_name": vendors.get(order.vendor_id),
            "stage": stage,
            "order_total": _money(total),
            "contributed": _money(contributed),
            "share": (contributed / total).quantize(Decimal("0.0001")) if total else ZERO,
            "distributed_value": _money(distributed),
            "received_at": _utc(receipt.received_at) if received else None,
            "distributed_at": _utc(distribution.distributed_at) if distribution else None,
            "items_complete": distribution.items_complete if distribution else None,
            "items": items[order_id],
            "funded_by": [
                {"donation_id": str(donation.id), "donated_at": _utc(donation.created_at),
                 "donation_amount": Decimal(donation.amount), "amount": Decimal(allocation.amount),
                 "status": allocation.status}
                for allocation, donation in funding[order_id]
            ],
        })
    history.sort(key=lambda entry: entry["ordered_at"], reverse=True)
    return history


def donor_family_detail(db: Session, donor_id: str, family_id: UUID, start: date | None, end: date) -> dict | None:
    """Return None when the donor's donations in the period did not fund this family."""
    rows = _donor_allocations(db, donor_id, start, end, family_id)
    if not rows:
        return None
    records, children = _families_with_children(db, [family_id])
    if not records:
        return None
    family, facility = records[0]
    family_children = children[family.id]
    surveys = _recent_ascending(
        db.query(FIESSurvey).filter(FIESSurvey.family_id == family.id, FIESSurvey.is_active.is_(True)),
        FIESSurvey.survey_date, FIES_HISTORY_LIMIT,
    )
    today = wib_today()
    children_detail = []
    for child in family_children:
        measurements = _recent_ascending(
            db.query(NutritionMeasurement).filter(
                NutritionMeasurement.child_id == child.id, NutritionMeasurement.is_active.is_(True),
            ),
            NutritionMeasurement.measurement_date, MEASUREMENT_LIMIT,
        ) if not child.is_unborn else []
        prenatal = _recent_ascending(
            db.query(PrenatalMeasurement).filter(
                PrenatalMeasurement.child_id == child.id, PrenatalMeasurement.is_active.is_(True),
            ),
            PrenatalMeasurement.measurement_date, MEASUREMENT_LIMIT,
        ) if child.is_unborn else []
        children_detail.append(_child_payload(child, measurements, prenatal, today))
    summary = _family_summaries(db, rows)[family.id]
    card = _family_card(family, facility, summary, surveys[-1] if surveys else None, family_children)
    return {
        **card,
        "family_size": family.family_size,
        "fies_history": [_fies_payload(survey) for survey in surveys],
        "children_detail": children_detail,
        "redemptions": _redemptions(db, rows),
    }
