"""Account management for admins: list users, create staff accounts, enable/disable accounts."""

from fastapi import HTTPException
from sqlalchemy import or_, select

from app.models import Courier, User
from app.security import hash_password
from app.services import auth_service, courier_service


def get_user(db, user_id):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail=f"User with id {user_id} not found")
    return user


def list_users(db, role=None, search=None, limit=50, offset=0):
    query = select(User)
    if role is not None:
        query = query.where(User.role == role)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.where(or_(User.email.ilike(pattern), User.username.ilike(pattern)))
    return db.scalars(query.order_by(User.id).limit(limit).offset(offset)).all()


def create_staff(db, data):
    """Create an owner, courier or admin account. A courier also gets a courier profile."""
    auth_service.check_identity_is_free(db, data.email, data.username)

    user = User(
        email=data.email,
        username=data.username,
        password_hash=hash_password(data.password.get_secret_value()),
        role=data.role,
    )
    if data.role == "courier":
        courier_service.check_phone_is_free(db, data.phone)
        user.courier = Courier(name=data.name, phone=data.phone, is_available=False)

    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def set_active(db, user_id, is_active, current_user):
    user = get_user(db, user_id)
    if user.id == current_user.id and not is_active:
        # Otherwise the last admin could lock everybody out
        raise HTTPException(status_code=409, detail="You cannot disable your own account")
    user.is_active = is_active
    db.commit()
    db.refresh(user)
    return user


def get_owner(db, user_id):
    """For restaurants.owner_id: the user must exist and have the role 'owner' (400 otherwise)."""
    user = db.get(User, user_id)
    if user is None or user.role != "owner":
        raise HTTPException(status_code=400, detail=f"User {user_id} is not a restaurant owner")
    return user
