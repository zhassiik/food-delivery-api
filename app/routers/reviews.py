from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models import User
from app.schemas.review import RestaurantRatingResponse, ReviewCreate, ReviewResponse
from app.services import review_service

# Reading reviews is public; writing one needs a login (only for your own delivered order).
# No prefix: reviews belong to an order, ratings belong to a restaurant
router = APIRouter(tags=["Reviews"])


@router.post("/orders/{order_id}/review", response_model=ReviewResponse, status_code=201)
def create_review(
    order_id: int,
    review_data: ReviewCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return review_service.create_review(db, order_id, review_data, current_user)


@router.get("/orders/{order_id}/review", response_model=ReviewResponse)
def get_review(order_id: int, db: Session = Depends(get_db)):
    return review_service.get_review(db, order_id)


@router.get("/restaurants/{restaurant_id}/reviews", response_model=List[ReviewResponse])
def list_restaurant_reviews(restaurant_id: int, db: Session = Depends(get_db)):
    return review_service.list_restaurant_reviews(db, restaurant_id)


@router.get("/restaurants/{restaurant_id}/rating", response_model=RestaurantRatingResponse)
def get_restaurant_rating(restaurant_id: int, db: Session = Depends(get_db)):
    return review_service.get_restaurant_rating(db, restaurant_id)
