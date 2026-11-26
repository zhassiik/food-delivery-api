"""
Reusable FastAPI dependencies for authentication and authorization.

    current_user = Depends(get_current_user)   -> any logged-in user, otherwise 401
    Depends(require_admin)                     -> only admins, otherwise 403
"""

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.security import decode_access_token

# Reads the "Authorization: Bearer <token>" header.
# If the header is missing, FastAPI returns 401 automatically.
# tokenUrl tells Swagger where to log in (the "Authorize" button).
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    """Return the user who owns the token, or raise 401."""
    try:
        payload = decode_access_token(token)
        user_id = int(payload["sub"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired", headers={"WWW-Authenticate": "Bearer"})
    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise HTTPException(status_code=401, detail="Invalid token", headers={"WWW-Authenticate": "Bearer"})

    # The user could have been deleted after the token was created
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="User no longer exists", headers={"WWW-Authenticate": "Bearer"})
    return user


def require_admin(current_user: User = Depends(get_current_user)):
    """Allow the request only for administrators (403 for everyone else)."""
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Only administrators can do this")
    return current_user
