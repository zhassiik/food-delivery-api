from typing import Annotated, Optional

from pydantic import BaseModel, ConfigDict, Field

# Amounts in tenge (₸)
Money = Annotated[float, Field(ge=0, le=100000)]


class RestaurantCreate(BaseModel):
    """Data the admin sends to create a restaurant."""

    # Remove spaces at the start/end, so "   " counts as an empty string
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=100, examples=["Bahandi"])
    cuisine_type: str = Field(min_length=1, max_length=50, examples=["Burgers"])
    address: str = Field(min_length=1, max_length=200, examples=["Алматы, Абай даңғылы 109в"])
    is_open: bool = True
    delivery_fee: Money = Field(default=0, examples=[500])
    min_order_amount: Money = Field(default=0, examples=[2000])
    owner_id: Optional[int] = Field(default=None, description="id of a user with the role 'owner'")


class RestaurantUpdate(BaseModel):
    """All fields are optional: only the sent fields are changed. Only an admin can change owner_id."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    cuisine_type: Optional[str] = Field(default=None, min_length=1, max_length=50)
    address: Optional[str] = Field(default=None, min_length=1, max_length=200)
    is_open: Optional[bool] = None
    delivery_fee: Optional[Money] = None
    min_order_amount: Optional[Money] = None
    owner_id: Optional[int] = None


class RestaurantResponse(BaseModel):
    """Data the API returns for a restaurant."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    cuisine_type: str
    address: str
    is_open: bool
    delivery_fee: float
    min_order_amount: float
    owner_id: Optional[int]
    # Filled only in the list (GET /restaurants), with one GROUP BY query
    average_rating: Optional[float] = None
    review_count: int = 0
