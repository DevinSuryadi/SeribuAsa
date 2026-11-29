from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel


class ImpactPeriod(BaseModel):
    start_date: date | None
    end_date: date


class DashboardSummary(BaseModel):
    received: Decimal
    pooled_received: Decimal
    legacy_received: Decimal
    reserved: Decimal
    spent: Decimal
    available: Decimal
    distributed: Decimal
    donations: int
    families: int
    facilities: int
    distributions: int


class ImpactMonth(BaseModel):
    month: str
    amount: Decimal
    count: int


class ImpactRegion(BaseModel):
    code: str
    name: str
    amount: Decimal
    families: int
    distributions: int


class ImpactDonation(BaseModel):
    id: str
    created_at: datetime
    amount: Decimal
    flow: str
    reserved: Decimal
    spent: Decimal
    families: int = 0


class DashboardImpactResponse(BaseModel):
    scope: Literal["personal", "platform"]
    period: ImpactPeriod
    generated_at: datetime
    summary: DashboardSummary
    trend: list[ImpactMonth]
    regions: list[ImpactRegion]
    recent_donations: list[ImpactDonation]


# Donor-only family impact. Identities are masked; no KK, address, phone,
# recipient name, evidence photo, or raw maternal measurements are exposed.
FamilyStage = Literal["in_progress", "at_facility", "delivered"]


class DonorFamilyFIES(BaseModel):
    score: int
    classification: str
    survey_date: datetime


class DonorFamilyContribution(BaseModel):
    contributed: Decimal
    reserved: Decimal
    spent: Decimal
    distributed: Decimal
    orders: int
    distributions: int
    last_distributed_at: datetime | None


class DonorImpactFamily(BaseModel):
    id: str
    display_name: str
    facility_name: str
    regency_name: str | None
    stage: FamilyStage
    latest_fies: DonorFamilyFIES | None
    children: int
    unborn_children: int
    contribution: DonorFamilyContribution


class DonorChildMeasurement(BaseModel):
    measurement_date: date
    weight: Decimal
    height: Decimal
    classification: str | None


class DonorChildPrenatalCheck(BaseModel):
    measurement_date: date
    gestational_age_weeks: int
    classification: str


class DonorImpactChild(BaseModel):
    id: str
    display_name: str
    status: Literal["unborn", "born"]
    gender: str | None
    age_months: int | None
    gestational_age_weeks: int | None
    latest_classification: str | None
    latest_checked_at: date | None
    measurements: list[DonorChildMeasurement]
    prenatal_checks: list[DonorChildPrenatalCheck]


class DonorRedemptionItem(BaseModel):
    product_name: str
    unit: str | None
    quantity: Decimal
    distributed_quantity: Decimal


class DonorRedemptionFunding(BaseModel):
    donation_id: str
    donated_at: datetime
    donation_amount: Decimal
    amount: Decimal
    status: Literal["reserved", "spent"]


class DonorRedemption(BaseModel):
    order_id: str
    ordered_at: datetime
    vendor_name: str | None
    stage: Literal["ordered", "shipped", "received", "distributed"]
    order_total: Decimal
    contributed: Decimal
    share: Decimal
    distributed_value: Decimal
    received_at: datetime | None
    distributed_at: datetime | None
    items_complete: bool | None
    items: list[DonorRedemptionItem]
    funded_by: list[DonorRedemptionFunding]


class DonorImpactFamilyDetail(DonorImpactFamily):
    family_size: int | None
    fies_history: list[DonorFamilyFIES]
    children_detail: list[DonorImpactChild]
    redemptions: list[DonorRedemption]
