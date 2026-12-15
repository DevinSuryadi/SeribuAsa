"""
Authentication Middleware
Supports both Supabase JWT validation (production) and mock auth (development)
"""
from fastapi import Depends, HTTPException, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.concurrency import run_in_threadpool
from typing import Optional, List
import logging
import os
import json
import base64
from uuid import UUID

from app.services.supabase_auth import supabase_auth
from app.config import settings
from app.database import SessionLocal
from app.models.user import UserProfile, DonorProfile, BeneficiaryProfile, VendorProfile
from app.models.facility import HealthFacility
from app.utils.cache import get_app_cache

cache = get_app_cache()

logger = logging.getLogger(__name__)

security = HTTPBearer(auto_error=False)
DEV_ALLOWED_ROLES = {
    "donor",
    "beneficiary",
    "vendor",
    "admin",
    "government",
    "corporate_donor",
    "health_facility",
}


class AuthenticatedUser:
    """Authenticated user information"""
    
    def __init__(self, user_id: str | UUID, email: str, role: str, email_verified: bool = False):
        # Keep UUID type for UUID-backed DB columns.
        self.user_id = user_id if isinstance(user_id, UUID) else UUID(str(user_id))
        self.email = email
        self.role = role
        self.email_verified = email_verified


def is_dev_mode() -> bool:
    # Mock identities require explicit opt-in and a local SQLite database.
    enabled = os.getenv("DEV_MODE", "").lower() == "true" or settings.DEV_MODE
    database_url = settings.DATABASE_URL or ""
    local_database = not database_url or database_url.startswith("sqlite")
    return enabled and local_database and not settings.MIDTRANS_IS_PRODUCTION


def _mock_dev_user() -> AuthenticatedUser:
    """Return deterministic mock user for local development without session token."""
    return AuthenticatedUser(
        user_id="00000000-0000-0000-0000-000000000001",
        email="donor@nutriguard.id",
        role="donor",
        email_verified=True,
    )


def _dev_user_from_headers(request: Request) -> Optional[AuthenticatedUser]:
    """Build development user identity from frontend-provided headers."""
    raw_user_id = request.headers.get("x-dev-user-id")
    if not raw_user_id:
        return None

    try:
        user_id = UUID(str(raw_user_id))
    except ValueError:
        logger.warning("[AUTH] Invalid x-dev-user-id header: %s", raw_user_id)
        return None

    role = (request.headers.get("x-dev-user-role") or "donor").strip().lower()
    if role not in DEV_ALLOWED_ROLES:
        role = "donor"

    email = (request.headers.get("x-dev-user-email") or f"{role}@nutriguard.id").strip()
    if not email:
        email = f"{role}@nutriguard.id"

    return AuthenticatedUser(
        user_id=user_id,
        email=email,
        role=role,
        email_verified=True,
    )


def _resolve_role_from_db(user_id: UUID, fallback_role: str | None) -> str | None:
    """Resolve role from local profile tables, fallback to provided role."""
    # Check cache first
    cached_role = cache.get("auth", str(user_id))
    if cached_role and cached_role != "health_facility":
        return cached_role
    
    resolved_role: str | None = None
    db = SessionLocal()
    try:
        if db.query(HealthFacility).filter(HealthFacility.account_user_id == user_id, HealthFacility.is_active.is_(True)).first():
            resolved_role = "health_facility"
        elif db.query(BeneficiaryProfile).filter(BeneficiaryProfile.user_id == user_id).first():
            resolved_role = "beneficiary"
        elif db.query(VendorProfile).filter(VendorProfile.user_id == user_id).first():
            resolved_role = "vendor"
        else:
            donor = db.query(DonorProfile).filter(DonorProfile.user_id == user_id).first()
            if donor:
                if donor.corporate_name:
                    resolved_role = "corporate_donor"
                else:
                    resolved_role = "donor"
            elif db.query(UserProfile).filter(UserProfile.user_id == user_id).first():
                resolved_role = fallback_role
            else:
                resolved_role = fallback_role
    except Exception as exc:
        logger.warning("[AUTH] Failed to resolve role from DB for %s: %s", user_id, str(exc))
        resolved_role = fallback_role
    finally:
        db.close()
    
    # Cache resolved role for 10 minutes
    if resolved_role:
        cache.set("auth", str(user_id), resolved_role, ttl_seconds=600)
    
    return resolved_role


def _normalize_role(raw_role: Optional[str]) -> Optional[str]:
    if not raw_role:
        return None
    role = str(raw_role).strip().lower()
    if role not in DEV_ALLOWED_ROLES:
        return None
    return role


def _decode_unverified_jwt_payload(token: str) -> Optional[dict]:
    """Decode JWT payload without signature verification (development fallback only)."""
    try:
        parts = token.split(".")
        if len(parts) < 2:
            return None
        payload_segment = parts[1]
        payload_segment += "=" * (-len(payload_segment) % 4)
        decoded = base64.urlsafe_b64decode(payload_segment.encode("utf-8")).decode("utf-8")
        payload = json.loads(decoded)
        if isinstance(payload, dict):
            return payload
        return None
    except Exception:
        return None


def _dev_user_from_unverified_token(token: str) -> Optional[AuthenticatedUser]:
    """Build development user identity from unverified token payload."""
    payload = _decode_unverified_jwt_payload(token)
    if not payload:
        return None

    raw_user_id = payload.get("sub") or payload.get("user_id")
    if not raw_user_id:
        return None

    try:
        user_id = UUID(str(raw_user_id))
    except ValueError:
        return None

    user_metadata = payload.get("user_metadata") if isinstance(payload.get("user_metadata"), dict) else {}
    app_metadata = payload.get("app_metadata") if isinstance(payload.get("app_metadata"), dict) else {}

    token_role = _normalize_role(
        user_metadata.get("role") or app_metadata.get("role") or payload.get("role")
    )
    role = token_role or _resolve_role_from_db(user_id, "donor")

    raw_email = payload.get("email") or user_metadata.get("email")
    email = str(raw_email).strip() if raw_email else f"{role}@nutriguard.id"
    if not email:
        email = f"{role}@nutriguard.id"

    return AuthenticatedUser(
        user_id=user_id,
        email=email,
        role=role,
        email_verified=True,
    )


async def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
) -> AuthenticatedUser:
    """
    Get current authenticated user.
    
    In production: Validates JWT token with Supabase
    In development: Returns mock user for testing
    """
    return await _authenticate_user(request, credentials, dev_mode=is_dev_mode())


async def get_verified_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> AuthenticatedUser:
    return await _authenticate_user(request, credentials, dev_mode=False)


async def _authenticate_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials],
    *,
    dev_mode: bool,
) -> AuthenticatedUser:

    # In development mode, allow missing token by falling back to mock user.
    # If a token is provided, always validate it so role-sensitive endpoints
    # (e.g. beneficiary cart) can use the real authenticated role.
    if not credentials:
        if dev_mode:
            dev_user = _dev_user_from_headers(request)
            if dev_user:
                logger.debug("Using development header authentication for user %s", dev_user.user_id)
                return dev_user

            logger.debug("Using mock authentication (development mode, no token)")
            return _mock_dev_user()

        logger.warning("[AUTH] Request without credentials - returning 401")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    # Production mode - validate Supabase JWT
    try:
        logger.info("[AUTH] Verifying JWT token...")
        token_data = await supabase_auth.verify_token(credentials.credentials)
        user_info = supabase_auth.extract_user_info(token_data)
        
        token_role = _normalize_role(user_info.get("role"))
        app_metadata = token_data.get("app_metadata") if isinstance(token_data.get("app_metadata"), dict) else {}
        trusted_role = _normalize_role(app_metadata.get("role"))
        # Role lookup uses synchronous SQLAlchemy/psycopg2. Keep database I/O
        # off the event loop so concurrent dashboard requests can make progress.
        db_role = await run_in_threadpool(
            _resolve_role_from_db, UUID(str(user_info["user_id"])), None
        )
        if trusted_role in {"admin", "government"}:
            actual_role = trusted_role
        elif db_role == "health_facility":
            actual_role = db_role
        elif token_role in {"admin", "government"}:
            # user_metadata is editable by the account owner.
            actual_role = db_role if db_role in {"donor", "corporate_donor", "beneficiary", "vendor"} else "unassigned"
        elif token_role == "health_facility":
            # User metadata is registration intent, never facility authorization.
            actual_role = "unassigned"
        else:
            actual_role = db_role or token_role or "donor"
            if not actual_role:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid authentication credentials",
                    headers={"WWW-Authenticate": "Bearer"},
                )

        if token_role and actual_role != token_role:
            logger.warning(
                "[AUTH] Role mismatch for user %s: token=%s db=%s",
                user_info["user_id"],
                token_role,
                actual_role,
            )

        logger.info(
            "[AUTH] JWT verified - user_id: %s, email: %s, role: %s",
            user_info["user_id"],
            user_info["email"],
            actual_role,
        )

        # Existing protected endpoints belong to the donor, beneficiary, vendor,
        # or admin flows. Facility APIs use their own verified facility dependency.
        if actual_role == "health_facility":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Akun fasilitas hanya dapat mengakses API fasilitas kesehatan",
            )
        
        return AuthenticatedUser(
            user_id=user_info["user_id"],
            email=user_info["email"],
            role=actual_role,
            email_verified=user_info["email_verified"]
        )
        
    except HTTPException:
        raise
    except ValueError as e:
        if dev_mode:
            dev_user = _dev_user_from_headers(request)
            if dev_user:
                logger.debug("Using development header fallback for user %s", dev_user.user_id)
                return dev_user

            dev_user_from_token = _dev_user_from_unverified_token(credentials.credentials)
            if dev_user_from_token:
                logger.debug("Using development unverified-token fallback for user %s", dev_user_from_token.user_id)
                return dev_user_from_token

            logger.warning("[AUTH] Token invalid in development mode, falling back to mock user: %s", str(e))
            return _mock_dev_user()

        logger.error(f"Authentication failed: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except Exception as e:
        if dev_mode:
            dev_user = _dev_user_from_headers(request)
            if dev_user:
                logger.debug("Using development header fallback for user %s", dev_user.user_id)
                return dev_user

            dev_user_from_token = _dev_user_from_unverified_token(credentials.credentials)
            if dev_user_from_token:
                logger.debug("Using development unverified-token fallback for user %s", dev_user_from_token.user_id)
                return dev_user_from_token

            logger.warning("[AUTH] Unexpected auth error in development mode, falling back to mock user: %s", str(e))
            return _mock_dev_user()

        logger.error(f"Unexpected authentication error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Authentication service error"
        )


def RequireRole(allowed_roles: List[str], *, allow_dev_auth: bool = True):
    """
    Dependency to require specific roles.
    
    Usage:
        @router.get("/admin")
        async def admin_endpoint(user: AuthenticatedUser = Depends(RequireRole(["admin"]))):
            ...
    """
    auth_dependency = get_current_user if allow_dev_auth else get_verified_user

    async def role_checker(
        current_user: AuthenticatedUser = Depends(auth_dependency)
    ) -> AuthenticatedUser:
        # Check if user has any of the allowed roles
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Insufficient permissions. Required roles: {', '.join(allowed_roles)}"
            )
        return current_user
    
    return role_checker


async def OptionalAuth(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
) -> Optional[AuthenticatedUser]:
    """
    Optional authentication - returns user if authenticated, None otherwise.
    Useful for endpoints that work for both authenticated and anonymous users.
    """
    if not credentials:
        return None
    
    try:
        token_data = await supabase_auth.verify_token(credentials.credentials)
        user_info = supabase_auth.extract_user_info(token_data)
        
        return AuthenticatedUser(
            user_id=user_info["user_id"],
            email=user_info["email"],
            role=user_info["role"],
            email_verified=user_info["email_verified"]
        )
    except Exception:
        return None
