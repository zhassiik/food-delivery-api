from typing import Annotated, Literal, Optional

from fastapi import APIRouter, Depends, Query

from app.database import SessionDep
from app.dependencies import AdminUser, require_admin
from app.schemas.user import StaffCreate, UserPublic, UserUpdate
from app.services import user_service

# Account management: administrators only
router = APIRouter(prefix="/users", tags=["Users (admin)"], dependencies=[Depends(require_admin)])


@router.get("", response_model=list[UserPublic])
def list_users(
    db: SessionDep,
    role: Optional[Literal["customer", "owner", "courier", "admin"]] = None,
    search: Optional[str] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    """Filters: ?role=courier&search=dan  Pagination: ?limit=20&offset=40"""
    return user_service.list_users(db, role, search, limit, offset)


@router.post("", response_model=UserPublic, status_code=201)
def create_staff_user(data: StaffCreate, db: SessionDep):
    """Create a restaurant owner, a courier (with a courier profile) or another admin."""
    return user_service.create_staff(db, data)


@router.patch("/{user_id}", response_model=UserPublic)
def update_user(user_id: int, data: UserUpdate, db: SessionDep, admin: AdminUser):
    """Enable or disable an account. A disabled user gets 403 on every request."""
    return user_service.set_active(db, user_id, data.is_active, admin)
