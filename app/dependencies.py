"""
Reusable FastAPI dependencies for authentication and authorization.

    current_user: CurrentUser               -> any logged-in, active user (401 / 403)
    admin: AdminUser                        -> only admins (403 for other roles)
    Depends(require_roles("owner", "admin")) -> only the listed roles

Every protected request goes through the same chain:
    Authorization header -> decode JWT -> load user from PostgreSQL -> check active -> check role
"""

from typing import Annotated

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer

from app.database import SessionDep
from app.models import User
from app.security import decode_access_token

# Reads the "Authorization: Bearer <token>" header.
# If the header is missing, FastAPI returns 401 automatically.
# tokenUrl tells Swagger where to log in (the "Authorize" button).
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def unauthorized(detail):
    # 401 must tell the client which kind of credentials to send
    return HTTPException(status_code=401, detail=detail, headers={"WWW-Authenticate": "Bearer"})


def get_current_user(token: Annotated[str, Depends(oauth2_scheme)], db: SessionDep) -> User:
    """Return the user who owns the token. 401 for a bad token, 403 for a disabled account."""
    try:
        payload = decode_access_token(token)
        user_id = int(payload["sub"])
    except jwt.ExpiredSignatureError:
        raise unauthorized("Token has expired")
    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise unauthorized("Invalid token")

    # The database, not the token, is the source of truth for the user's status and role
    user = db.get(User, user_id)
    if user is None:
        raise unauthorized("User no longer exists")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account is disabled")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_roles(*roles):
    """Build a dependency that lets only the given roles through (deny by default)."""

    def check_role(current_user: CurrentUser) -> User:
        if current_user.role not in roles:
            if roles == ("admin",):
                raise HTTPException(status_code=403, detail="Only administrators can do this")
            raise HTTPException(status_code=403, detail=f"This action is only for: {', '.join(roles)}")
        return current_user

    return check_role


require_admin = require_roles("admin")

AdminUser = Annotated[User, Depends(require_admin)]
CourierUser = Annotated[User, Depends(require_roles("courier"))]
