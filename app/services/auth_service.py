"""Business logic for registration and login."""

from fastapi import HTTPException

from app.models import Customer, User
from app.security import create_access_token, hash_password, verify_password
from app.services import customer_service


def register_user(db, user_data):
    """Create a customer profile and a login account for it, in one transaction."""
    if db.query(User).filter(User.email == user_data.email).first() is not None:
        raise HTTPException(status_code=409, detail=f"Email {user_data.email} is already registered")

    # The phone number belongs to the customer profile and must be unique too
    customer_service.check_phone_is_free(db, user_data.phone)

    customer = Customer(name=user_data.name, phone=user_data.phone, address=user_data.address)
    user = User(
        email=user_data.email,
        password_hash=hash_password(user_data.password),  # only the hash is saved
        role="customer",  # nobody can register as admin
        customer=customer,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def login(db, email, password):
    """Check the email and password. Return a JWT access token, or raise 401."""
    user = db.query(User).filter(User.email == email.strip().lower()).first()

    # The same message for "no such email" and "wrong password",
    # so an attacker cannot find out which emails are registered.
    if user is None or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_access_token(user.id, user.role)
    return {"access_token": token, "token_type": "bearer"}
