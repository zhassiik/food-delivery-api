"""Registration, login and password changes."""

from fastapi import HTTPException
from sqlalchemy import or_, select

from app.models import Customer, User
from app.security import create_access_token, hash_password, verify_password
from app.services import customer_service


def check_identity_is_free(db, email, username):
    """Email and username must be unique (409 Conflict). The database UNIQUE constraints back this up."""
    if db.scalar(select(User).where(User.email == email)) is not None:
        raise HTTPException(status_code=409, detail=f"Email {email} is already registered")
    if db.scalar(select(User).where(User.username == username)) is not None:
        raise HTTPException(status_code=409, detail=f"Username {username} is already taken")


def register_customer(db, data):
    """Validate -> check uniqueness -> hash -> insert profile + account -> return public data."""
    check_identity_is_free(db, data.email, data.username)
    customer_service.check_phone_is_free(db, data.phone)

    customer = Customer(name=data.name, phone=data.phone, address=data.address)
    user = User(
        email=data.email,
        username=data.username,
        # get_secret_value() is the only way to read a SecretStr
        password_hash=hash_password(data.password.get_secret_value()),
        role="customer",  # nobody can choose their own role
        customer=customer,
    )
    db.add(user)
    db.commit()  # users + customers in ONE transaction
    db.refresh(user)
    return user


def authenticate(db, login_name, password):
    """Find the user by email OR username and check the password. Returns the user or None."""
    login_name = login_name.strip().lower()
    user = db.scalar(select(User).where(or_(User.email == login_name, User.username == login_name)))
    if user is None:
        return None

    is_correct, new_hash = verify_password(password, user.password_hash)
    if not is_correct:
        return None

    # An old bcrypt hash is replaced by an Argon2 hash now that we know the password
    if new_hash is not None:
        user.password_hash = new_hash
        db.commit()
    return user


def login(db, login_name, password):
    user = authenticate(db, login_name, password)
    if user is None:
        # The same answer for "no such user" and "wrong password",
        # so an attacker cannot find out which emails are registered.
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account is disabled")
    return {"access_token": create_access_token(user.id), "token_type": "bearer"}


def change_password(db, user, data):
    is_correct, _ = verify_password(data.current_password.get_secret_value(), user.password_hash)
    if not is_correct:
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    user.password_hash = hash_password(data.new_password.get_secret_value())
    db.commit()
