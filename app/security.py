"""
Password hashing and JWT tokens.

SECRET_KEY is read from the environment (.env file). Anyone who knows it can create valid tokens,
so it must never be pushed to GitHub.
"""

import os
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from dotenv import load_dotenv

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY is not set. Add it to your .env file (see .env.example).")

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))


def hash_password(password):
    """Turn a plain password into a bcrypt hash. A new random salt is used every time."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password, password_hash):
    """Check a plain password against the saved hash."""
    password_bytes = password.encode("utf-8")
    if len(password_bytes) > 72:  # bcrypt cannot check longer passwords
        return False
    return bcrypt.checkpw(password_bytes, password_hash.encode("utf-8"))


def create_access_token(user_id, role):
    """Create a signed JWT that says who the user is and when the token expires."""
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": str(user_id),  # "subject": the user id
        "role": role,
        "exp": expire,        # PyJWT rejects the token after this time
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_access_token(token):
    """Check the signature and expiry time. Raises jwt.InvalidTokenError if the token is bad."""
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
