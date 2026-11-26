from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class CourierCreate(BaseModel):
    """Data the client sends to add a courier."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=100, examples=["Daniyar Seitkali"])
    phone: str = Field(min_length=1, max_length=20, examples=["+7-701-555-0101"])
    is_available: bool = True


class CourierUpdate(BaseModel):
    """All fields are optional: only the sent fields are changed."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    phone: Optional[str] = Field(default=None, min_length=1, max_length=20)
    is_available: Optional[bool] = None


class CourierResponse(BaseModel):
    """Data the API returns for a courier."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    phone: str
    is_available: bool
