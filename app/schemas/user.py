from datetime import datetime
from typing import Annotated, Literal, Optional

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    SecretStr,
    StringConstraints,
    model_validator,
)

# EmailStr checks the format with the email-validator package; then we store it in lower case,
# so "Maria@Test.com" and "maria@test.com" are the same account.
Email = Annotated[EmailStr, AfterValidator(str.lower)]

# Letters, digits and "_" only, 3-30 characters, e.g. "maria_l"
Username = Annotated[
    str,
    StringConstraints(strip_whitespace=True, to_lower=True, min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_]+$"),
]

# SecretStr hides the value: printing or logging the model shows "**********", not the password
Password = Annotated[SecretStr, Field(min_length=8, max_length=128)]

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=20)]
Address = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class UserRegister(BaseModel):
    """POST /auth/register: creates a customer account AND its delivery profile."""

    email: Email = Field(examples=["maria@example.com"])
    username: Username = Field(examples=["maria"])
    password: Password = Field(examples=["maria12345"])
    name: Name = Field(examples=["Maria Lopez"])
    phone: Phone = Field(examples=["+1-555-0199"])
    address: Address = Field(examples=["7 River Street"])


class StaffCreate(BaseModel):
    """POST /users (admin only): creates a restaurant owner, a courier or another admin."""

    email: Email
    username: Username
    password: Password
    role: Literal["owner", "courier", "admin"]
    # A courier account also gets a courier profile, so these two are required for couriers
    name: Optional[Name] = None
    phone: Optional[Phone] = None

    @model_validator(mode="after")
    def courier_needs_profile(self):
        if self.role == "courier" and (not self.name or not self.phone):
            raise ValueError("name and phone are required for a courier account")
        return self


class UserUpdate(BaseModel):
    """PATCH /users/{id} (admin only): enable or disable an account."""

    is_active: bool


class PasswordChange(BaseModel):
    """PATCH /auth/me/password"""

    current_password: SecretStr
    new_password: Password


class UserPublic(BaseModel):
    """What the API shows about a user. The password hash is never returned."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    username: str
    role: str
    is_active: bool
    customer_id: Optional[int]  # only customers have a delivery profile
    courier_id: Optional[int]   # only couriers have a courier profile
    created_at: datetime


class TokenResponse(BaseModel):
    """Answer of POST /auth/login."""

    access_token: str
    token_type: Literal["bearer"] = "bearer"
