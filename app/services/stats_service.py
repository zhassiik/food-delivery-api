"""Numbers for the dashboards, calculated in PostgreSQL with COUNT, SUM, AVG and GROUP BY."""

from sqlalchemy import func, select

from app.models import Courier, Customer, Order, OrderItem, Restaurant
from app.services import restaurant_service, review_service
from app.services.order_service import ACTIVE_STATUSES


def money(value):
    return round(float(value or 0), 2)


def orders_by_status(db, restaurant_id=None):
    query = select(Order.status, func.count(Order.id)).group_by(Order.status)
    if restaurant_id is not None:
        query = query.where(Order.restaurant_id == restaurant_id)
    return [{"status": status, "count": count} for status, count in db.execute(query).all()]


def overview(db):
    count = lambda query: db.scalar(query) or 0  # noqa: E731

    # Revenue per restaurant: only delivered orders count as earned money
    top = db.execute(
        select(Restaurant.id, Restaurant.name, func.count(Order.id), func.sum(Order.total_price))
        .join(Order, Order.restaurant_id == Restaurant.id)
        .where(Order.status == "delivered")
        .group_by(Restaurant.id, Restaurant.name)
        .order_by(func.sum(Order.total_price).desc())
        .limit(5)
    ).all()

    return {
        "total_orders": count(select(func.count(Order.id))),
        "active_orders": count(select(func.count(Order.id)).where(Order.status.in_(ACTIVE_STATUSES))),
        "delivered_orders": count(select(func.count(Order.id)).where(Order.status == "delivered")),
        "revenue": money(db.scalar(select(func.sum(Order.total_price)).where(Order.status == "delivered"))),
        "customers": count(select(func.count(Customer.id))),
        "restaurants": count(select(func.count(Restaurant.id))),
        "couriers_on_shift": count(select(func.count(Courier.id)).where(Courier.is_available.is_(True))),
        "orders_by_status": orders_by_status(db),
        "top_restaurants": [
            {"restaurant_id": rid, "name": name, "orders": orders, "revenue": money(revenue)}
            for rid, name, orders, revenue in top
        ],
    }


def restaurant_stats(db, restaurant_id, current_user):
    restaurant = restaurant_service.get_restaurant(db, restaurant_id)
    restaurant_service.check_can_manage(restaurant, current_user)

    delivered = select(Order).where(Order.restaurant_id == restaurant_id, Order.status == "delivered").subquery()
    revenue, average_order_value = db.execute(
        select(func.sum(delivered.c.total_price), func.avg(delivered.c.total_price))
    ).one()

    # The 5 most ordered dishes (cancelled orders do not count)
    popular = db.execute(
        select(OrderItem.name, func.sum(OrderItem.quantity).label("quantity"))
        .join(Order)
        .where(Order.restaurant_id == restaurant_id, Order.status != "cancelled")
        .group_by(OrderItem.name)
        .order_by(func.sum(OrderItem.quantity).desc())
        .limit(5)
    ).all()

    review_count, average_rating = review_service.rating_of(db, restaurant_id)
    return {
        "restaurant_id": restaurant_id,
        "total_orders": db.scalar(select(func.count(Order.id)).where(Order.restaurant_id == restaurant_id)) or 0,
        "active_orders": db.scalar(
            select(func.count(Order.id)).where(Order.restaurant_id == restaurant_id, Order.status.in_(ACTIVE_STATUSES))
        ) or 0,
        "revenue": money(revenue),
        "average_order_value": money(average_order_value) if average_order_value is not None else None,
        "average_rating": average_rating,
        "review_count": review_count,
        "orders_by_status": orders_by_status(db, restaurant_id),
        "popular_items": [{"name": name, "quantity": int(quantity)} for name, quantity in popular],
    }
