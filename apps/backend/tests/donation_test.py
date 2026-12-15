import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.middleware.auth import AuthenticatedUser, RequireRole
from app.schemas.donation import DonationCreate

# role 
cek_role_donasi = RequireRole(["donor", "admin", "corporate_donor"])

def pengguna(role):
    return AuthenticatedUser(
        user_id="00000000-0000-0000-0000-000000000001", email="a@contoh.id", role=role
    )

async def test_donatur_dengan_nominal_valid_berhasil():
    donatur = pengguna("donor")

    assert await cek_role_donasi(current_user=donatur) is donatur
    assert DonationCreate(amount=50000).amount == 50000


def test_nominal_nol_ditolak():
    with pytest.raises(ValidationError):
        DonationCreate(amount=0)


async def test_vendor_tidak_boleh_berdonasi():
    with pytest.raises(HTTPException) as error:
        await cek_role_donasi(current_user=pengguna("vendor"))

    assert error.value.status_code == 403