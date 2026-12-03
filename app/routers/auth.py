from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.security import OAuth2PasswordRequestForm

from app.database import SessionDep
from app.dependencies import CurrentUser
from app.schemas.user import PasswordChange, TokenResponse, UserPublic, UserRegister
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/register", response_model=UserPublic, status_code=201)
def register(data: UserRegister, db: SessionDep):
    """Create a customer account. Then log in with POST /auth/login."""
    return auth_service.register_customer(db, data)


@router.post("/login", response_model=TokenResponse)
def login(form: Annotated[OAuth2PasswordRequestForm, Depends()], db: SessionDep):
    """Log in with your EMAIL or USERNAME in the "username" field, and your password.

    This is an OAuth2 form (not JSON); the Swagger "Authorize" button uses it too.
    """
    return auth_service.login(db, form.username, form.password)


@router.get("/me", response_model=UserPublic)
def read_me(current_user: CurrentUser):
    """The user who owns the token."""
    return current_user


@router.patch("/me/password", status_code=204)
def change_password(data: PasswordChange, current_user: CurrentUser, db: SessionDep):
    auth_service.change_password(db, current_user, data)
