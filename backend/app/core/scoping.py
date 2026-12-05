from __future__ import annotations

from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.entities import AuthorityWardAssignment, Municipality, User, Ward


def get_assigned_ward_ids(db: Session, user: User) -> Optional[set[str]]:
    """Return restricted ward IDs for an AUTHORITY user with explicit assignments, or None if unrestricted."""
    if user.role != "AUTHORITY":
        return None
    if not user.municipality_id:
        return set()

    rows = (
        db.query(AuthorityWardAssignment.ward_id)
        .join(Ward, AuthorityWardAssignment.ward_id == Ward.id)
        .filter(
            AuthorityWardAssignment.user_id == user.id,
            Ward.municipality_id == user.municipality_id,
        )
        .all()
    )
    if not rows:
        return None
    return {row[0] for row in rows}


def resolve_municipality_scope(
    db: Session,
    current_user: User,
    requested_municipality_id: Optional[str] = None,
) -> Optional[str]:
    """Enforce server-side municipality authorization for ADMIN and AUTHORITY callers."""
    if current_user.role == "ADMIN":
        if requested_municipality_id:
            exists = db.query(Municipality.id).filter(Municipality.id == requested_municipality_id).first()
            if not exists:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Selected municipality was not found.",
                )
            return requested_municipality_id
        return None

    if current_user.role == "AUTHORITY":
        if not current_user.municipality_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your authority account is not assigned to any municipality.",
            )
        if requested_municipality_id and requested_municipality_id != current_user.municipality_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: cannot access data outside your assigned municipality.",
            )
        return current_user.municipality_id

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to access this resource.",
    )


def resolve_ward_scope(
    db: Session,
    current_user: User,
    requested_municipality_id: Optional[str] = None,
    requested_ward_id: Optional[str] = None,
) -> tuple[Optional[str], Optional[set[str]]]:
    """Resolve effective (municipality_id, allowed_ward_ids) enforcing RBAC and hierarchy integrity."""
    muni_id = resolve_municipality_scope(db, current_user, requested_municipality_id)
    assigned_ward_ids = get_assigned_ward_ids(db, current_user)

    if requested_ward_id:
        ward = db.query(Ward).filter(Ward.id == requested_ward_id).first()
        if not ward:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ward not found.")

        if muni_id and ward.municipality_id != muni_id:
            if current_user.role == "AUTHORITY":
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Access denied: ward does not belong to your assigned municipality.",
                )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected ward does not belong to the chosen municipality.",
            )

        if assigned_ward_ids is not None and ward.id not in assigned_ward_ids:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: ward is outside your assigned jurisdiction.",
            )

        return (muni_id or ward.municipality_id, {ward.id})

    return (muni_id, assigned_ward_ids)


def assert_ward_in_scope(db: Session, current_user: User, ward_id: str) -> Ward:
    """Fetch ward and verify current_user is authorized for both its municipality and ward."""
    ward = db.query(Ward).filter(Ward.id == ward_id).first()
    if not ward:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ward not found.")

    if current_user.role == "ADMIN":
        return ward

    if current_user.role == "AUTHORITY":
        if not current_user.municipality_id or ward.municipality_id != current_user.municipality_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: ward belongs to another municipality.",
            )
        assigned_ward_ids = get_assigned_ward_ids(db, current_user)
        if assigned_ward_ids is not None and ward.id not in assigned_ward_ids:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: ward is outside your assigned wards.",
            )
        return ward

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to access this ward.",
    )


def assert_entity_in_scope(
    db: Session,
    current_user: User,
    entity_municipality_id: Optional[str],
    entity_ward_id: Optional[str],
    entity_label: str = "record",
) -> None:
    """Verify an entity (Report, Alert, etc.) falls within the caller's municipality & ward scope."""
    if current_user.role == "ADMIN":
        return

    if current_user.role == "AUTHORITY":
        if not current_user.municipality_id or entity_municipality_id != current_user.municipality_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied: this {entity_label} belongs to another municipality.",
            )
        assigned_ward_ids = get_assigned_ward_ids(db, current_user)
        if assigned_ward_ids is not None:
            if not entity_ward_id or entity_ward_id not in assigned_ward_ids:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"Access denied: this {entity_label} is outside your assigned wards.",
                )
        return

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=f"You do not have permission to access this {entity_label}.",
    )
