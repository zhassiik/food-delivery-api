"""Business logic for reviews."""

from fastapi import HTTPException
from sqlalchemy import func, select

from app.models import Order, Review
from app.services import order_service, restaurant_service


def create_review(db, order_id, review_data, current_user):
    """A customer can review an order only once, and only after it was delivered."""
    order = order_service.get_order(db, order_id)

    # Only the customer who placed the order can review it
    if current_user.role != "customer" or order.customer_id != current_user.customer_id:
        raise HTTPException(status_code=403, detail="You can review only your own orders")

    if order.status != "delivered":
        raise HTTPException(
            status_code=409,
            detail=f"Order {order_id} is '{order.status}'. Only delivered orders can be reviewed",
        )

    if order.review is not None:
        raise HTTPException(status_code=409, detail=f"Order {order_id} already has a review")

    review = Review(order_id=order_id, **review_data.model_dump())
    db.add(review)
    db.commit()
    db.refresh(review)
    return review


def get_review(db, order_id):
    order = order_service.get_order(db, order_id)
    if order.review is None:
        raise HTTPException(status_code=404, detail=f"Order {order_id} has no review yet")
    return order.review


def list_restaurant_reviews(db, restaurant_id, limit=50, offset=0):
    restaurant_service.get_restaurant(db, restaurant_id)  # 404 if the restaurant does not exist

    # Reviews are linked to orders, so JOIN orders to filter by restaurant. Newest first.
    query = (
        select(Review)
        .join(Order)
        .where(Order.restaurant_id == restaurant_id)
        .order_by(Review.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return db.scalars(query).all()


def rating_of(db, restaurant_id):
    """(review_count, average_rating) calculated by PostgreSQL with COUNT and AVG."""
    review_count, average = db.execute(
        select(func.count(Review.id), func.avg(Review.rating))
        .join(Order)
        .where(Order.restaurant_id == restaurant_id)
    ).one()
    return review_count, (round(float(average), 2) if average is not None else None)


def get_restaurant_rating(db, restaurant_id):
    restaurant_service.get_restaurant(db, restaurant_id)
    review_count, average_rating = rating_of(db, restaurant_id)
    return {"restaurant_id": restaurant_id, "review_count": review_count, "average_rating": average_rating}
