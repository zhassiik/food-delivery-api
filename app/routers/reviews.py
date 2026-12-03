from typing import Annotated

from fastapi import APIRouter, Query

from app.database import SessionDep
from app.dependencies import CurrentUser
from app.schemas.review import RestaurantRatingResponse, ReviewCreate, ReviewResponse
from app.services import review_service

# Reading reviews is public; writing one needs a login (only for your own delivered order).
router = APIRouter(tags=["Reviews"])


@router.post("/orders/{order_id}/review", response_model=ReviewResponse, status_code=201)
def create_review(order_id: int, data: ReviewCreate, db: SessionDep, current_user: CurrentUser):
    return review_service.create_review(db, order_id, data, current_user)


@router.get("/orders/{order_id}/review", response_model=ReviewResponse)
def get_review(order_id: int, db: SessionDep):
    return review_service.get_review(db, order_id)


@router.get("/restaurants/{restaurant_id}/reviews", response_model=list[ReviewResponse])
def list_restaurant_reviews(
    restaurant_id: int,
    db: SessionDep,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    return review_service.list_restaurant_reviews(db, restaurant_id, limit, offset)


@router.get("/restaurants/{restaurant_id}/rating", response_model=RestaurantRatingResponse)
def get_restaurant_rating(restaurant_id: int, db: SessionDep):
    return review_service.get_restaurant_rating(db, restaurant_id)
