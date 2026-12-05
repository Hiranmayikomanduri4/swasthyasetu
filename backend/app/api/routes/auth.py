from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.security import create_access_token, get_current_user, hash_password, verify_password
from app.database.session import get_db
from app.models.entities import CitizenProfile, District, Municipality, User, Ward
from app.schemas.schemas import (
    AuthResponse,
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    UserOut,
)
from app.services.supabase_client import register_supabase_user
from app.utils.serializers import serialize_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register_citizen(payload: RegisterRequest, db: Session = Depends(get_db)) -> AuthResponse:
    email = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    ward = (
        db.query(Ward)
        .options(joinedload(Ward.municipality).joinedload(Municipality.district).joinedload(District.state))
        .filter(Ward.id == payload.ward_id)
        .first()
    )
    if not ward or not ward.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected ward does not exist or is inactive.",
        )

    if not ward.municipality_id or not ward.municipality or not ward.municipality.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected ward is not linked to an active municipality.",
        )

    if payload.municipality_id and ward.municipality_id != payload.municipality_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected ward does not belong to the chosen municipality.",
        )

    supabase_uid = await register_supabase_user(
        email=email,
        password=payload.password,
        full_name=payload.full_name.strip(),
        role="CITIZEN",
    )
    if supabase_uid and db.query(User).filter(User.supabase_uid == supabase_uid).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Supabase account is already linked to an existing user.",
        )

    # Security rule: public registration ALWAYS assigns CITIZEN role
    user = User(
        supabase_uid=supabase_uid,
        email=email,
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip() if payload.phone else None,
        password_hash=hash_password(payload.password),
        role="CITIZEN",
        municipality_id=ward.municipality_id,
        ward_id=ward.id,
        is_active=True,
    )
    try:
        db.add(user)
        db.flush()

        profile = CitizenProfile(
            user_id=user.id,
            municipality_id=ward.municipality_id,
            ward_id=ward.id,
            address_landmark=payload.address_landmark.strip() if payload.address_landmark else None,
            household_size=payload.household_size or 4,
        )
        db.add(profile)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email or Supabase identity already exists.",
        ) from exc

    user = (
        db.query(User)
        .options(joinedload(User.municipality), joinedload(User.ward), joinedload(User.ward_assignments))
        .filter(User.id == user.id)
        .first()
    )
    token = create_access_token(subject=user.id, role=user.role, email=user.email)
    return AuthResponse(access_token=token, user=serialize_user(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    email = payload.email.strip().lower()
    user = (
        db.query(User)
        .options(joinedload(User.municipality), joinedload(User.ward), joinedload(User.ward_assignments))
        .filter(User.email == email)
        .first()
    )

    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Contact system administration.",
        )

    if payload.portal == "authority" and user.role not in ("AUTHORITY", "ADMIN"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied. This portal is restricted to authorized health officials.",
        )

    if payload.portal == "citizen" and user.role != "CITIZEN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Official accounts must sign in through the Authority Login portal.",
        )

    token = create_access_token(subject=user.id, role=user.role, email=user.email)
    return AuthResponse(access_token=token, user=serialize_user(user))


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest) -> dict:
    # Do not leak whether an email is registered
    if settings.supabase_enabled:
        return {
            "message": (
                "If an account matches this email, password recovery instructions will be sent via Supabase Auth."
            ),
            "email": payload.email,
            "configured": True,
        }
    return {
        "message": (
            "Password reset email delivery requires an SMTP or Supabase Auth email provider. "
            "In local development mode, please contact your block administrator or register a new citizen account."
        ),
        "email": payload.email,
        "configured": False,
    }


@router.get("/me", response_model=UserOut)
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    hydrated = (
        db.query(User)
        .options(joinedload(User.municipality), joinedload(User.ward), joinedload(User.ward_assignments))
        .filter(User.id == current_user.id)
        .first()
    )
    return serialize_user(hydrated or current_user)
