from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class MenuItemCreate(BaseModel):
    """Data for a new menu item. restaurant_id comes from the URL: POST /restaurants/{id}/menu-items"""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=100, examples=["Чизбургер говядина"])
    description: str = Field(default="", max_length=300, examples=["сиыр етінен жасалған котлет, ірімшік"])
    category: str = Field(default="Main", min_length=1, max_length=50, examples=["Бургерлер"])
    price: float = Field(gt=0, le=100000, examples=[1650])  # tenge; must be greater than 0
    is_available: bool = True


class MenuItemUpdate(BaseModel):
    """All fields are optional: only the sent fields are changed."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    description: Optional[str] = Field(default=None, max_length=300)
    category: Optional[str] = Field(default=None, min_length=1, max_length=50)
    price: Optional[float] = Field(default=None, gt=0, le=100000)
    is_available: Optional[bool] = None


class MenuItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    restaurant_id: int
    name: str
    description: str
    category: str
    price: float
    is_available: bool
