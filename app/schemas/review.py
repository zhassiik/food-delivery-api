from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class ReviewCreate(BaseModel):
    """Data the client sends to review a delivered order."""

    model_config = ConfigDict(str_strip_whitespace=True)

    rating: int = Field(ge=1, le=5, examples=[5])  # 1 to 5 stars
    comment: str = Field(default="", max_length=500, examples=["Hot and fast, thank you!"])


class ReviewResponse(BaseModel):
    """Data the API returns for a review."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: int
    rating: int
    comment: str
    created_at: datetime


class RestaurantRatingResponse(BaseModel):
    """Average rating of one restaurant, calculated from the reviews of its orders."""

    restaurant_id: int
    review_count: int
    average_rating: Optional[float]  # None if the restaurant has no reviews yet
