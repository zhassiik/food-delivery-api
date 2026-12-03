"""Business logic for restaurants."""

from fastapi import HTTPException
from sqlalchemy import func, or_, select

from app.models import Order, Restaurant, Review
from app.services import order_service, user_service


def get_restaurant(db, restaurant_id):
    """Return the restaurant or raise 404 if it does not exist."""
    restaurant = db.get(Restaurant, restaurant_id)
    if restaurant is None:
        raise HTTPException(status_code=404, detail=f"Restaurant with id {restaurant_id} not found")
    return restaurant


def check_can_manage(restaurant, current_user):
    """Admins manage every restaurant; an owner only their own restaurants (403 otherwise)."""
    if current_user.role == "admin":
        return
    if current_user.role == "owner" and restaurant.owner_id == current_user.id:
        return
    raise HTTPException(status_code=403, detail="You can manage only your own restaurants")


# Sorting options for GET /restaurants?sort=...
SORT_OPTIONS = ["name", "newest", "rating", "delivery_fee"]


def list_restaurants(db, search=None, cuisine_type=None, is_open=None, owner_id=None,
                     sort="name", limit=50, offset=0):
    query = select(Restaurant)
    if search:
        # ILIKE = case-insensitive LIKE; % means "any text"
        pattern = f"%{search.strip()}%"
        query = query.where(or_(Restaurant.name.ilike(pattern), Restaurant.cuisine_type.ilike(pattern)))
    if cuisine_type:
        query = query.where(func.lower(Restaurant.cuisine_type) == cuisine_type.strip().lower())
    if is_open is not None:
        query = query.where(Restaurant.is_open == is_open)
    if owner_id is not None:
        query = query.where(Restaurant.owner_id == owner_id)

    if sort == "rating":
        # Average rating per restaurant, from reviews -> orders (restaurants without reviews last)
        rating = (
            select(Order.restaurant_id, func.avg(Review.rating).label("avg_rating"))
            .join(Review, Review.order_id == Order.id)
            .group_by(Order.restaurant_id)
            .subquery()
        )
        query = query.outerjoin(rating, rating.c.restaurant_id == Restaurant.id).order_by(
            rating.c.avg_rating.desc().nulls_last(), Restaurant.id
        )
    elif sort == "newest":
        query = query.order_by(Restaurant.id.desc())
    elif sort == "delivery_fee":
        query = query.order_by(Restaurant.delivery_fee, Restaurant.id)
    else:
        query = query.order_by(Restaurant.name, Restaurant.id)

    restaurants = db.scalars(query.limit(limit).offset(offset)).all()
    attach_ratings(db, restaurants)
    return restaurants


def attach_ratings(db, restaurants):
    """Add average_rating and review_count to every restaurant of the list.

    ONE query with GROUP BY for the whole list, instead of one query per restaurant (the "N+1" problem).
    """
    ids = [restaurant.id for restaurant in restaurants]
    rows = db.execute(
        select(Order.restaurant_id, func.avg(Review.rating), func.count(Review.id))
        .join(Review, Review.order_id == Order.id)
        .where(Order.restaurant_id.in_(ids))
        .group_by(Order.restaurant_id)
    ).all()
    ratings = {restaurant_id: (round(float(average), 2), count) for restaurant_id, average, count in rows}
    for restaurant in restaurants:
        restaurant.average_rating, restaurant.review_count = ratings.get(restaurant.id, (None, 0))


def list_cuisines(db):
    """All cuisine types, for the filter buttons of the frontend."""
    return db.scalars(select(Restaurant.cuisine_type).distinct().order_by(Restaurant.cuisine_type)).all()


def create_restaurant(db, data):
    if data.owner_id is not None:
        user_service.get_owner(db, data.owner_id)
    restaurant = Restaurant(**data.model_dump())
    db.add(restaurant)
    db.commit()
    db.refresh(restaurant)  # load the id that PostgreSQL generated
    return restaurant


def update_restaurant(db, restaurant_id, data, current_user):
    restaurant = get_restaurant(db, restaurant_id)
    check_can_manage(restaurant, current_user)

    # Only the fields the client actually sent
    changes = data.model_dump(exclude_unset=True)
    if "owner_id" in changes:
        if current_user.role != "admin":
            raise HTTPException(status_code=403, detail="Only an administrator can change the owner")
        if changes["owner_id"] is not None:
            user_service.get_owner(db, changes["owner_id"])
    # None is allowed only for owner_id (= remove the owner); for other fields it means "no change"
    changes = {field: value for field, value in changes.items() if value is not None or field == "owner_id"}

    for field, value in changes.items():
        setattr(restaurant, field, value)
    db.commit()
    db.refresh(restaurant)
    return restaurant


def delete_restaurant(db, restaurant_id):
    restaurant = get_restaurant(db, restaurant_id)

    if order_service.restaurant_has_active_orders(db, restaurant_id):
        raise HTTPException(status_code=409, detail="Cannot delete restaurant: it has active orders")

    if restaurant.orders:
        raise HTTPException(
            status_code=409,
            detail="Cannot delete restaurant: it has order history. Set is_open to false instead",
        )

    # Its menu items are deleted too (cascade)
    db.delete(restaurant)
    db.commit()
