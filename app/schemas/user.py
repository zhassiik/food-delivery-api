from datetime import datetime
from typing import Annotated, Optional

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

# Text fields: spaces at the start/end are removed, then the length is checked.
# (The password is NOT stripped: spaces in a password are allowed.)
Email = Annotated[
    str,
    StringConstraints(strip_whitespace=True, to_lower=True, min_length=3, max_length=255,
                      pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$"),
]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20)]
Address = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class UserRegister(BaseModel):
    """Data for POST /auth/register. Creates a login account AND a customer profile."""

    email: Email = Field(examples=["maria@example.com"])
    password: str = Field(min_length=8, max_length=72, examples=["maria12345"])
    name: Name = Field(examples=["Maria Lopez"])
    phone: Phone = Field(examples=["+1-555-0199"])
    address: Address = Field(examples=["7 River Street"])

    @field_validator("password")
    @classmethod
    def password_fits_bcrypt(cls, value):
        # bcrypt works with at most 72 bytes (a Cyrillic letter takes 2 bytes)
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password is too long (maximum 72 bytes)")
        return value


class UserResponse(BaseModel):
    """Data the API returns about a user. The password hash is never returned."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    role: str
    customer_id: Optional[int]  # None for admins
    created_at: datetime


class TokenResponse(BaseModel):
    """Answer of POST /auth/login."""

    access_token: str
    token_type: str = "bearer"
