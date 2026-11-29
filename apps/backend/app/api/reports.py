"""
Reports Router
Handles analytics reports for donors, vendors, and government
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional
from datetime import date
from uuid import UUID

from app.database import get_db
from app.schemas.impact_dashboard import DashboardImpactResponse, DonorImpactFamily, DonorImpactFamilyDetail
from app.services.report_generator import ReportGenerator
from app.middleware.auth import get_current_user, AuthenticatedUser, RequireRole
from app.schemas.reports import (
    ImpactReportResponse,
    SalesReportResponse,
    RegionalReportResponse,
    DemographicsReportResponse,
    SettlementReportResponse,
)
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/reports", tags=["reports"])


def _impact_period(start_date: Optional[date], end_date: Optional[date]) -> date:
    """Resolve the inclusive WIB end date of a donation cohort, rejecting invalid ranges."""
    from datetime import datetime
    from zoneinfo import ZoneInfo

    end = end_date or datetime.now(ZoneInfo("Asia/Jakarta")).date()
    if (start_date and start_date > end) or end == date.max:
        raise HTTPException(status_code=422, detail="Rentang tanggal tidak valid")
    return end


@router.get("/impact-dashboard", response_model=DashboardImpactResponse)
def impact_dashboard(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(RequireRole(["admin", "donor", "corporate_donor"])),
):
    from app.services.impact_dashboard import generate_dashboard

    end = _impact_period(start_date, end_date)
    return generate_dashboard(db, start_date, end, None if current_user.role == "admin" else current_user.user_id)


@router.get("/impact-dashboard/families", response_model=list[DonorImpactFamily])
def donor_impact_families(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(RequireRole(["donor", "corporate_donor"])),
):
    """Families funded by the signed-in donor's own donations in the period."""
    from app.services.donor_impact import donor_families

    return donor_families(db, current_user.user_id, start_date, _impact_period(start_date, end_date))


@router.get("/impact-dashboard/families/{family_id}", response_model=DonorImpactFamilyDetail)
def donor_impact_family_detail(
    family_id: UUID,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(RequireRole(["donor", "corporate_donor"])),
):
    """One funded family's status and the redemptions paid by this donor; 404 otherwise."""
    from app.services.donor_impact import donor_family_detail

    detail = donor_family_detail(db, current_user.user_id, family_id, start_date, _impact_period(start_date, end_date))
    if detail is None:
        raise HTTPException(status_code=404, detail="Keluarga tidak ditemukan pada dampak donasi Anda")
    return detail


@router.get("/impact", response_model=ImpactReportResponse)
async def get_impact_report(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Get impact report for donor dashboard"""
    result = ReportGenerator.generate_impact_report(
        db,
        donor_id=current_user.user_id,
        start_date=start_date,
        end_date=end_date,
    )
    return ImpactReportResponse(**result)


@router.get("/sales", response_model=SalesReportResponse)
def get_sales_report(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Get sales report for vendor dashboard"""
    result = ReportGenerator.generate_sales_report(
        db,
        vendor_id=current_user.user_id,
        start_date=start_date,
        end_date=end_date,
    )
    return SalesReportResponse(**result)


@router.get("/regional", response_model=RegionalReportResponse)
async def get_regional_report(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(RequireRole(["government", "admin"])),
):
    """Get regional analytics for government dashboard"""
    result = ReportGenerator.generate_regional_report(
        db,
        start_date=start_date,
        end_date=end_date,
    )
    return RegionalReportResponse(**result)


@router.get("/demographics", response_model=DemographicsReportResponse)
async def get_demographics_report(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(RequireRole(["government", "admin"])),
):
    """Get demographic breakdown reports"""
    result = ReportGenerator.generate_demographics_report(db)
    return DemographicsReportResponse(**result)


@router.get("/settlements", response_model=SettlementReportResponse)
async def get_settlement_report(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Get settlement report for vendor dashboard"""
    result = ReportGenerator.generate_settlement_report(
        db,
        vendor_id=current_user.user_id,
        start_date=start_date,
        end_date=end_date,
    )
    return SettlementReportResponse(**result)
