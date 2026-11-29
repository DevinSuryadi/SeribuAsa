"""Donor family impact: only families a donor's own money paid for, privacy-limited."""
from datetime import date, datetime
from decimal import Decimal
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.middleware.auth import AuthenticatedUser, get_current_user
from app.models.donation import Donation
from app.models.facility import (
    AidDistribution,
    AidDistributionItem,
    FacilityOrderReceipt,
    HealthFacility,
    OrderFundingAllocation,
    RecipientFamily,
)
from app.models.nutrition import FIESSurvey, NutritionMeasurement
from app.models.product import Order, OrderItem, Product
from app.models.user import Child, DonorProfile, GenderEnum, UserProfile, VendorProfile
from app.services.donor_impact import donor_families, donor_family_detail, mask_name
from app.services.impact_dashboard import generate_dashboard

END = date(2026, 11, 30)


@pytest.fixture()
def donor_db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        a, b, vendor, staff = uuid4(), uuid4(), uuid4(), uuid4()
        db.add_all([UserProfile(user_id=i, full_name="Test") for i in (a, b, vendor, staff)])
        db.flush()
        db.add_all([
            DonorProfile(user_id=a), DonorProfile(user_id=b),
            VendorProfile(user_id=vendor, store_name="Toko Sehat", store_address="Alamat"),
        ])
        facility = HealthFacility(account_user_id=staff, name="Puskesmas Melati", province_code="15", regency_code="15.71")
        db.add(facility)
        db.flush()
        shared = RecipientFamily(health_facility_id=facility.id, head_name="Siti Aminah Rahma",
                                 kk_number="1111111111111111", address="PRIVATE ADDRESS", phone="0800PRIVATE")
        other = RecipientFamily(health_facility_id=facility.id, head_name="Budi Hartono", kk_number="2222222222222222")
        product = Product(vendor_id=vendor, name="Telur ayam", price=25000, voucher_price=25000, unit="kg", stock_quantity=50)
        db.add_all([shared, other, product])
        db.flush()
        db.add_all([
            Child(family_id=shared.id, full_name="Ani Lestari", date_of_birth=date(2025, 5, 1), gender=GenderEnum.female),
            Child(family_id=shared.id, full_name="Bayi Ny. Siti", mother_name="PRIVATE MOTHER",
                  last_menstrual_period=date(2026, 6, 1), expected_birth_date=date(2027, 3, 8)),
            FIESSurvey(family_id=shared.id, responses={}, score=7, classification="severe",
                       survey_date=datetime(2026, 9, 1), survey_month=9, survey_year=2026),
            FIESSurvey(family_id=shared.id, responses={}, score=4, classification="moderate",
                       survey_date=datetime(2026, 11, 1), survey_month=11, survey_year=2026),
        ])
        db.flush()
        child = db.query(Child).filter_by(full_name="Ani Lestari").one()
        db.add_all([
            NutritionMeasurement(child_id=child.id, measurement_date=date(2026, 9, 2), weight=Decimal("7.10"),
                                 height=Decimal("68.0"), classification="moderate_malnourished"),
            NutritionMeasurement(child_id=child.id, measurement_date=date(2026, 11, 2), weight=Decimal("8.00"),
                                 height=Decimal("71.5"), classification="normal"),
        ])
        # Donor A gives 50.000 once; donor B gives 300.000.
        donation_a = Donation(donor_id=a, amount=50000, status="success", funding_flow="pooled",
                              created_at=datetime(2026, 11, 3, 3))
        donation_b = Donation(donor_id=b, amount=300000, status="success", funding_flow="pooled",
                              created_at=datetime(2026, 11, 4, 3))
        db.add_all([donation_a, donation_b])
        # Shared order of 100.000: 50.000 from A, 50.000 from B; half of it handed over so far.
        shared_order = Order(vendor_id=vendor, family_id=shared.id, health_facility_id=facility.id,
                             order_flow="facility_delivery", total_amount=100000, status="completed",
                             created_at=datetime(2026, 11, 5, 3))
        other_order = Order(vendor_id=vendor, family_id=other.id, health_facility_id=facility.id,
                            order_flow="facility_delivery", total_amount=75000, status="processing",
                            created_at=datetime(2026, 11, 6, 3))
        db.add_all([shared_order, other_order])
        db.flush()
        item = OrderItem(order_id=shared_order.id, product_id=product.id, quantity=4, price=25000, subtotal=100000)
        db.add_all([
            item,
            OrderItem(order_id=other_order.id, product_id=product.id, quantity=3, price=25000, subtotal=75000),
            FacilityOrderReceipt(order_id=shared_order.id, received_by_user_id=staff, status="accepted",
                                 received_at=datetime(2026, 11, 7, 3)),
        ])
        distribution = AidDistribution(order_id=shared_order.id, family_id=shared.id, recorded_by_user_id=staff,
                                       recipient_name="PRIVATE RECIPIENT", evidence_url="https://private.example/photo.jpg",
                                       distributed_at=datetime(2026, 11, 8, 3), items_complete=False)
        db.add(distribution)
        db.flush()
        db.add_all([
            AidDistributionItem(distribution_id=distribution.id, order_item_id=item.id, order_id=shared_order.id, quantity=2),
            OrderFundingAllocation(donation_id=donation_a.id, order_id=shared_order.id, amount=50000, status="spent"),
            OrderFundingAllocation(donation_id=donation_b.id, order_id=shared_order.id, amount=50000, status="spent"),
            OrderFundingAllocation(donation_id=donation_b.id, order_id=other_order.id, amount=75000, status="reserved"),
        ])
        db.commit()
        yield db, a, b, shared, other


def test_mask_name_keeps_first_name_only():
    assert mask_name("Siti Aminah Rahma") == "Siti A. R."
    assert mask_name("Budi") == "Budi"
    assert mask_name("  ") == "Tanpa nama"


def test_single_used_donation_sees_only_the_family_it_paid_for(donor_db):
    db, a, b, shared, other = donor_db
    families = donor_families(db, str(a), None, END)
    assert [family["id"] for family in families] == [str(shared.id)]
    card = families[0]
    assert card["display_name"] == "Keluarga Siti A. R."
    assert card["stage"] == "delivered"
    assert card["latest_fies"]["classification"] == "moderate"
    assert (card["children"], card["unborn_children"]) == (1, 1)
    assert card["contribution"]["contributed"] == Decimal("50000.00")
    # Half the goods were handed over, so half of A's share counts as delivered.
    assert card["contribution"]["distributed"] == Decimal("25000.00")
    assert card["contribution"]["distributions"] == 1
    # The family count matches the summary card on the impact dashboard.
    report = generate_dashboard(db, None, END, str(a))
    assert report["summary"]["families"] == 1
    assert [d["families"] for d in report["recent_donations"]] == [1]
    assert [d["families"] for d in generate_dashboard(db, None, END, str(b))["recent_donations"]] == [2]

    by_b = {family["id"]: family for family in donor_families(db, str(b), None, END)}
    assert set(by_b) == {str(shared.id), str(other.id)}
    assert by_b[str(other.id)]["stage"] == "in_progress"
    assert by_b[str(other.id)]["latest_fies"] is None


def test_detail_shows_status_growth_and_only_the_donors_redemptions(donor_db):
    db, a, _, shared, other = donor_db
    assert donor_family_detail(db, str(a), other.id, None, END) is None
    detail = donor_family_detail(db, str(a), shared.id, None, END)
    assert [s["classification"] for s in detail["fies_history"]] == ["severe", "moderate"]
    born, unborn = detail["children_detail"]
    assert born["display_name"] == "Ani L."
    assert [m["classification"] for m in born["measurements"]] == ["moderate_malnourished", "normal"]
    assert born["latest_classification"] == "normal"
    assert unborn["display_name"] == "Calon bayi"
    assert unborn["status"] == "unborn"
    [redemption] = detail["redemptions"]
    assert redemption["stage"] == "distributed"
    assert redemption["contributed"] == Decimal("50000.00")
    assert redemption["share"] == Decimal("0.5000")
    assert redemption["items"][0]["product_name"] == "Telur ayam"
    assert redemption["items"][0]["distributed_quantity"] == 2
    assert [f["donation_amount"] for f in redemption["funded_by"]] == [50000]
    # A donation outside the selected period no longer reveals the family.
    assert donor_family_detail(db, str(a), shared.id, date(2026, 11, 4), END) is None


def test_released_allocation_hides_the_family(donor_db):
    db, a, _, _, _ = donor_db
    allocation = db.query(OrderFundingAllocation).join(Donation).filter(Donation.donor_id == a).one()
    allocation.status = "released"
    db.flush()
    assert donor_families(db, str(a), None, END) == []


def test_endpoints_are_donor_only_and_private(donor_db):
    db, a, _, shared, other = donor_db
    app.dependency_overrides[get_db] = lambda: db
    role = ["donor"]
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(user_id=str(a), email="donor@example.org", role=role[0])
    try:
        client = TestClient(app)
        base = "/api/v1/reports/impact-dashboard/families"
        listing = client.get(f"{base}?end_date={END}")
        assert listing.status_code == 200, listing.text
        assert [family["id"] for family in listing.json()] == [str(shared.id)]
        detail = client.get(f"{base}/{shared.id}?end_date={END}")
        assert detail.status_code == 200, detail.text
        for secret in ("PRIVATE", "1111111111111111", "Aminah", "Lestari", "private.example", "kk_number"):
            assert secret not in listing.text + detail.text
        assert client.get(f"{base}/{other.id}?end_date={END}").status_code == 404
        assert client.get(f"{base}/{uuid4()}").status_code == 404
        assert client.get(f"{base}?start_date=2026-12-01&end_date=2026-11-01").status_code == 422
        for denied in ("admin", "vendor", "health_facility", "beneficiary"):
            role[0] = denied
            assert client.get(base).status_code == 403
    finally:
        app.dependency_overrides.clear()
