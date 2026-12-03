"""
Password hashing (Argon2) and JWT access tokens.

Passwords: Argon2 is the recommended password hashing algorithm. It is one-way, salted and
deliberately slow (it also uses a lot of memory), so stolen hashes are very hard to crack.
Accounts created before this version have bcrypt hashes: they still work, and they are
upgraded to Argon2 automatically the next time the user logs in.
"""

from datetime import datetime, timedelta, timezone

import jwt
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher
from pwdlib.hashers.bcrypt import BcryptHasher

from app.config import settings

# The first hasher creates new hashes; the others are only used to check old hashes
password_hasher = PasswordHash((Argon2Hasher(), BcryptHasher()))


def hash_password(password):
    """Turn a plain password into an Argon2 hash like "$argon2id$v=19$m=65536,t=3,p=4$..."."""
    return password_hasher.hash(password)


def verify_password(password, password_hash):
    """Check a password against the saved hash.

    Returns (is_correct, new_hash). new_hash is not None when the saved hash uses an old
    algorithm (bcrypt): the caller saves new_hash, so the account moves to Argon2.
    """
    try:
        return password_hasher.verify_and_update(password, password_hash)
    except Exception:
        # A broken or unknown hash format is treated as a wrong password
        return False, None


def create_access_token(user_id):
    """Create a signed JWT. It only says WHO the user is (sub) and how long the token is valid.

    The role is NOT put into the token: it is read from the database on every request,
    so a role change or a disabled account takes effect immediately.
    """
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),  # subject: the user id
        "iat": now,           # issued at
        "exp": now + timedelta(minutes=settings.access_token_expire_minutes),  # expiration
    }
    return jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token):
    """Check the signature and the expiry time. Raises jwt.InvalidTokenError if the token is bad."""
    # algorithms is an explicit allow-list: a token with any other algorithm is rejected
    return jwt.decode(token, settings.secret_key, algorithms=[settings.jwt_algorithm])
