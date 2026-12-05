from __future__ import annotations

import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, func, or_
from sqlalchemy.orm import Session, joinedload

from app.core.security import require_roles
from app.database.session import get_db
from app.models.entities import (
    AuthorityActivityLog,
    District,
    Municipality,
    State,
    User,
    Ward,
)
from app.schemas.schemas import (
    DistrictOut,
    MunicipalityCreateRequest,
    MunicipalityOut,
    MunicipalityUpdateRequest,
    PaginatedMunicipalitiesOut,
    StateOut,
    WardCreateRequest,
    WardOut,
    WardUpdateRequest,
)
from app.utils.serializers import (
    serialize_district,
    serialize_municipality,
    serialize_state,
    serialize_ward,
)

router = APIRouter(tags=["Locations & Hierarchy"])


def _parse_ward_number(code: str) -> Optional[int]:
    match = re.match(r"^(?:W-?)?(\d+)$", (code or "").strip(), re.IGNORECASE)
    return int(match.group(1)) if match else None


def _get_ward_counts_by_municipality(db: Session, municipality_ids: list[str]) -> dict[str, tuple[int, int]]:
    if not municipality_ids:
        return {}
    rows = (
        db.query(
            Ward.municipality_id,
            func.count(Ward.id),
            func.sum(case((Ward.is_active.is_(True), 1), else_=0)),
        )
        .filter(Ward.municipality_id.in_(municipality_ids))
        .group_by(Ward.municipality_id)
        .all()
    )
    return {
        m_id: (int(total or 0), int(active or 0))
        for m_id, total, active in rows
        if m_id is not None
    }


def _load_municipality_or_404(db: Session, municipality_id: str) -> Municipality:
    muni = (
        db.query(Municipality)
        .options(joinedload(Municipality.district).joinedload(District.state))
        .filter(Municipality.id == municipality_id)
        .first()
    )
    if not muni:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Municipality not found.")
    return muni


@router.get("/states", response_model=list[StateOut])
def list_states(
    include_inactive: bool = Query(False),
    db: Session = Depends(get_db),
) -> list[StateOut]:
    query = db.query(State)
    if not include_inactive:
        query = query.filter(State.is_active.is_(True))
    states = query.order_by(State.name.asc()).all()
    return [serialize_state(s) for s in states]


@router.get("/districts", response_model=list[DistrictOut])
def list_districts(
    state_id: Optional[str] = Query(None),
    include_inactive: bool = Query(False),
    db: Session = Depends(get_db),
) -> list[DistrictOut]:
    query = db.query(District).options(joinedload(District.state))
    if state_id:
        query = query.filter(District.state_id == state_id)
    if not include_inactive:
        query = query.filter(District.is_active.is_(True))
    districts = query.order_by(District.name.asc()).all()
    return [serialize_district(d) for d in districts]


@router.get("/municipalities", response_model=PaginatedMunicipalitiesOut)
def list_municipalities(
    state_id: Optional[str] = Query(None),
    district_id: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    active_only: bool = Query(True),
    include_inactive: bool = Query(False),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> PaginatedMunicipalitiesOut:
    query = db.query(Municipality).options(
        joinedload(Municipality.district).joinedload(District.state)
    )
    if district_id:
        query = query.filter(Municipality.district_id == district_id)
    if state_id:
        query = query.join(District, Municipality.district_id == District.id).filter(
            District.state_id == state_id
        )
    if active_only and not include_inactive:
        query = query.filter(Municipality.is_active.is_(True))
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Municipality.name.ilike(pattern),
                Municipality.code.ilike(pattern),
            )
        )

    total = query.count()
    items = (
        query.order_by(Municipality.is_demo_data.asc(), Municipality.name.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    counts = _get_ward_counts_by_municipality(db, [m.id for m in items])
    serialized = [
        serialize_municipality(
            m,
            ward_count=counts.get(m.id, (0, 0))[0],
            active_ward_count=counts.get(m.id, (0, 0))[1],
        )
        for m in items
    ]
    return PaginatedMunicipalitiesOut(
        items=serialized,
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/municipalities/{municipality_id}", response_model=MunicipalityOut)
def get_municipality_detail(
    municipality_id: str,
    db: Session = Depends(get_db),
) -> MunicipalityOut:
    muni = _load_municipality_or_404(db, municipality_id)
    counts = _get_ward_counts_by_municipality(db, [muni.id])
    total_w, active_w = counts.get(muni.id, (0, 0))
    return serialize_municipality(muni, ward_count=total_w, active_ward_count=active_w)


@router.post("/municipalities", response_model=MunicipalityOut, status_code=status.HTTP_201_CREATED)
def create_municipality(
    payload: MunicipalityCreateRequest,
    current_user: User = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
) -> MunicipalityOut:
    clean_name = payload.name.strip()
    clean_code = payload.code.strip().upper()
    if not clean_name or not clean_code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Municipality name and code are required.",
        )

    # Resolve or create parent State & District safely
    district: Optional[District] = None
    if payload.district_id:
        district = (
            db.query(District)
            .options(joinedload(District.state))
            .filter(District.id == payload.district_id)
            .first()
        )
        if not district:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected district not found.")
        if payload.state_id and district.state_id != payload.state_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected district does not belong to the chosen state.",
            )
    else:
        if not payload.district_name or not payload.district_name.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Provide either district_id or district_name.",
            )
        state: Optional[State] = None
        if payload.state_id:
            state = db.query(State).filter(State.id == payload.state_id).first()
            if not state:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected state not found.")
        elif payload.state_name and payload.state_name.strip():
            s_name = payload.state_name.strip()
            state = db.query(State).filter(func.lower(State.name) == s_name.lower()).first()
            if not state:
                s_code = (payload.state_code or re.sub(r"[^A-Z0-9]", "", s_name.upper())[:6] or "IN").upper()
                if db.query(State).filter(func.lower(State.code) == s_code.lower()).first():
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=f"State code '{s_code}' already exists for another state.",
                    )
                state = State(country_code="IN", country_name="India", name=s_name, code=s_code)
                db.add(state)
                db.flush()
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Provide either state_id or state_name when creating a district.",
            )

        d_name = payload.district_name.strip()
        district = (
            db.query(District)
            .filter(District.state_id == state.id, func.lower(District.name) == d_name.lower())
            .first()
        )
        if not district:
            d_code = (
                payload.district_code.strip().upper()
                if payload.district_code
                else f"{state.code}-{re.sub(r'[^A-Z0-9]', '', d_name.upper())[:12]}"
            )
            if db.query(District).filter(func.lower(District.code) == d_code.lower()).first():
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"District code '{d_code}' already exists.",
                )
            district = District(state_id=state.id, name=d_name, code=d_code)
            db.add(district)
            db.flush()

    if db.query(Municipality).filter(func.lower(Municipality.code) == clean_code.lower()).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A municipality with code '{clean_code}' already exists.",
        )

    if (
        db.query(Municipality)
        .filter(
            Municipality.district_id == district.id,
            func.lower(Municipality.name) == clean_name.lower(),
        )
        .first()
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Municipality '{clean_name}' already exists in {district.name}.",
        )

    if (payload.center_lat is None) != (payload.center_lng is None):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both latitude and longitude must be provided together, or left empty.",
        )

    muni = Municipality(
        district_id=district.id,
        name=clean_name,
        code=clean_code,
        local_body_type=payload.local_body_type,
        center_lat=payload.center_lat,
        center_lng=payload.center_lng,
        boundary_geojson=payload.boundary_geojson,
        is_verified=payload.is_verified,
        is_demo_data=payload.is_demo_data,
        data_source=(payload.data_source or ("DEMO_SEED" if payload.is_demo_data else "ADMIN_CREATED")).strip(),
        is_active=payload.is_active,
    )
    db.add(muni)
    db.flush()

    db.add(
        AuthorityActivityLog(
            municipality_id=muni.id,
            actor_id=current_user.id,
            action_type="CREATED_MUNICIPALITY",
            entity_type="municipality",
            entity_id=muni.id,
            details={"name": muni.name, "code": muni.code, "district_id": muni.district_id},
        )
    )
    db.commit()

    created = _load_municipality_or_404(db, muni.id)
    return serialize_municipality(created, ward_count=0, active_ward_count=0)


@router.put("/municipalities/{municipality_id}", response_model=MunicipalityOut)
@router.patch("/municipalities/{municipality_id}", response_model=MunicipalityOut)
def update_municipality(
    municipality_id: str,
    payload: MunicipalityUpdateRequest,
    current_user: User = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
) -> MunicipalityOut:
    muni = _load_municipality_or_404(db, municipality_id)

    target_district_id = payload.district_id or muni.district_id
    if payload.district_id and payload.district_id != muni.district_id:
        dist = db.query(District).options(joinedload(District.state)).filter(District.id == payload.district_id).first()
        if not dist:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target district not found.")
        muni.district_id = dist.id

    target_name = payload.name.strip() if payload.name is not None else muni.name
    target_code = payload.code.strip().upper() if payload.code is not None else muni.code

    if (
        db.query(Municipality)
        .filter(
            Municipality.id != muni.id,
            func.lower(Municipality.code) == target_code.lower(),
        )
        .first()
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Municipality code '{target_code}' is already in use.",
        )

    if (
        db.query(Municipality)
        .filter(
            Municipality.id != muni.id,
            Municipality.district_id == target_district_id,
            func.lower(Municipality.name) == target_name.lower(),
        )
        .first()
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Municipality '{target_name}' already exists in this district.",
        )

    if payload.name is not None:
        muni.name = target_name
    if payload.code is not None:
        muni.code = target_code
    if payload.local_body_type is not None:
        muni.local_body_type = payload.local_body_type
    if "center_lat" in payload.model_fields_set or "center_lng" in payload.model_fields_set:
        next_lat = payload.center_lat if "center_lat" in payload.model_fields_set else muni.center_lat
        next_lng = payload.center_lng if "center_lng" in payload.model_fields_set else muni.center_lng
        if (next_lat is None) != (next_lng is None):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Both latitude and longitude must be provided together, or both cleared.",
            )
        muni.center_lat = next_lat
        muni.center_lng = next_lng
    if "boundary_geojson" in payload.model_fields_set:
        muni.boundary_geojson = payload.boundary_geojson
    if payload.is_verified is not None:
        muni.is_verified = payload.is_verified
    if payload.is_demo_data is not None:
        muni.is_demo_data = payload.is_demo_data
    if payload.data_source is not None:
        muni.data_source = payload.data_source.strip() or None
    if payload.is_active is not None:
        muni.is_active = payload.is_active

    # Keep ward district/state text aligned when municipality district changes
    if payload.district_id:
        refreshed_dist = (
            db.query(District).options(joinedload(District.state)).filter(District.id == muni.district_id).first()
        )
        if refreshed_dist:
            for w in db.query(Ward).filter(Ward.municipality_id == muni.id).all():
                w.district = refreshed_dist.name
                if refreshed_dist.state:
                    w.state = refreshed_dist.state.name

    db.add(
        AuthorityActivityLog(
            municipality_id=muni.id,
            actor_id=current_user.id,
            action_type="UPDATED_MUNICIPALITY",
            entity_type="municipality",
            entity_id=muni.id,
            details={"name": muni.name, "code": muni.code, "is_active": muni.is_active},
        )
    )
    db.commit()

    updated = _load_municipality_or_404(db, muni.id)
    counts = _get_ward_counts_by_municipality(db, [updated.id])
    total_w, active_w = counts.get(updated.id, (0, 0))
    return serialize_municipality(updated, ward_count=total_w, active_ward_count=active_w)


@router.get("/municipalities/{municipality_id}/wards", response_model=list[WardOut])
def list_wards_for_municipality(
    municipality_id: str,
    include_inactive: bool = Query(False),
    db: Session = Depends(get_db),
) -> list[WardOut]:
    _load_municipality_or_404(db, municipality_id)
    query = (
        db.query(Ward)
        .options(
            joinedload(Ward.municipality)
            .joinedload(Municipality.district)
            .joinedload(District.state)
        )
        .filter(Ward.municipality_id == municipality_id)
    )
    if not include_inactive:
        query = query.filter(Ward.is_active.is_(True))
    wards = query.order_by(Ward.ward_number.asc().nulls_last(), Ward.code.asc()).all()
    return [serialize_ward(w) for w in wards]


@router.post("/wards", response_model=WardOut, status_code=status.HTTP_201_CREATED)
def create_ward(
    payload: WardCreateRequest,
    current_user: User = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
) -> WardOut:
    muni = _load_municipality_or_404(db, payload.municipality_id)
    if not muni.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot add wards to an inactive municipality.",
        )

    clean_name = payload.name.strip()
    clean_code = payload.code.strip().upper()
    if not clean_name or not clean_code:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Ward name and code are required.")

    if (payload.center_lat is None) != (payload.center_lng is None):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide both latitude and longitude together, or leave both empty.",
        )

    dup_code = (
        db.query(Ward)
        .filter(Ward.municipality_id == muni.id, func.lower(Ward.code) == clean_code.lower())
        .first()
    )
    if dup_code:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ward code '{clean_code}' already exists in {muni.name}.",
        )

    dup_name = (
        db.query(Ward)
        .filter(Ward.municipality_id == muni.id, func.lower(Ward.name) == clean_name.lower())
        .first()
    )
    if dup_name:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ward '{clean_name}' already exists in {muni.name}.",
        )

    dist_name = muni.district.name if muni.district else "Unknown District"
    state_name = muni.district.state.name if (muni.district and muni.district.state) else "India"
    ward = Ward(
        municipality_id=muni.id,
        name=clean_name,
        code=clean_code,
        ward_number=payload.ward_number if payload.ward_number is not None else _parse_ward_number(clean_code),
        district=dist_name,
        state=state_name,
        population=payload.population,
        center_lat=payload.center_lat,
        center_lng=payload.center_lng,
        boundary_geojson=payload.boundary_geojson,
        is_verified=payload.is_verified,
        is_demo_data=payload.is_demo_data,
        data_source=(payload.data_source or ("DEMO_SEED" if payload.is_demo_data else "ADMIN_CREATED")).strip(),
        is_active=payload.is_active,
    )
    db.add(ward)
    db.flush()

    db.add(
        AuthorityActivityLog(
            municipality_id=muni.id,
            actor_id=current_user.id,
            action_type="CREATED_WARD",
            entity_type="ward",
            entity_id=ward.id,
            details={"ward_name": ward.name, "ward_code": ward.code, "municipality_id": muni.id},
        )
    )
    db.commit()

    created = (
        db.query(Ward)
        .options(
            joinedload(Ward.municipality)
            .joinedload(Municipality.district)
            .joinedload(District.state)
        )
        .filter(Ward.id == ward.id)
        .first()
    )
    return serialize_ward(created)


@router.put("/wards/{ward_id}", response_model=WardOut)
@router.patch("/wards/{ward_id}", response_model=WardOut)
def update_ward(
    ward_id: str,
    payload: WardUpdateRequest,
    current_user: User = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
) -> WardOut:
    ward = (
        db.query(Ward)
        .options(
            joinedload(Ward.municipality)
            .joinedload(Municipality.district)
            .joinedload(District.state)
        )
        .filter(Ward.id == ward_id)
        .first()
    )
    if not ward:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ward not found.")

    target_name = payload.name.strip() if payload.name is not None else ward.name
    target_code = payload.code.strip().upper() if payload.code is not None else ward.code

    if ward.municipality_id:
        dup_code = (
            db.query(Ward)
            .filter(
                Ward.id != ward.id,
                Ward.municipality_id == ward.municipality_id,
                func.lower(Ward.code) == target_code.lower(),
            )
            .first()
        )
        if dup_code:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ward code '{target_code}' already exists in this municipality.",
            )
        dup_name = (
            db.query(Ward)
            .filter(
                Ward.id != ward.id,
                Ward.municipality_id == ward.municipality_id,
                func.lower(Ward.name) == target_name.lower(),
            )
            .first()
        )
        if dup_name:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ward name '{target_name}' already exists in this municipality.",
            )

    if payload.name is not None:
        ward.name = target_name
    if payload.code is not None:
        ward.code = target_code
    if "ward_number" in payload.model_fields_set:
        ward.ward_number = payload.ward_number
    if payload.population is not None:
        ward.population = payload.population
    if "center_lat" in payload.model_fields_set or "center_lng" in payload.model_fields_set:
        next_lat = payload.center_lat if "center_lat" in payload.model_fields_set else ward.center_lat
        next_lng = payload.center_lng if "center_lng" in payload.model_fields_set else ward.center_lng
        if (next_lat is None) != (next_lng is None):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Both latitude and longitude must be provided together, or both cleared.",
            )
        ward.center_lat = next_lat
        ward.center_lng = next_lng
    if "boundary_geojson" in payload.model_fields_set:
        ward.boundary_geojson = payload.boundary_geojson
    if payload.is_verified is not None:
        ward.is_verified = payload.is_verified
    if payload.is_demo_data is not None:
        ward.is_demo_data = payload.is_demo_data
    if payload.data_source is not None:
        ward.data_source = payload.data_source.strip() or None
    if payload.is_active is not None:
        ward.is_active = payload.is_active

    db.add(
        AuthorityActivityLog(
            municipality_id=ward.municipality_id,
            actor_id=current_user.id,
            action_type="UPDATED_WARD",
            entity_type="ward",
            entity_id=ward.id,
            details={"ward_name": ward.name, "ward_code": ward.code, "is_active": ward.is_active},
        )
    )
    db.commit()
    db.refresh(ward)
    return serialize_ward(ward)
