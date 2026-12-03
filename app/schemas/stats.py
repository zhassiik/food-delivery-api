from typing import Optional

from pydantic import BaseModel


class StatusCount(BaseModel):
    status: str
    count: int


class RestaurantRevenue(BaseModel):
    restaurant_id: int
    name: str
    orders: int
    revenue: float


class PopularItem(BaseModel):
    name: str
    quantity: int


class OverviewStats(BaseModel):
    """GET /stats/overview (admin): numbers for the admin dashboard."""

    total_orders: int
    active_orders: int
    delivered_orders: int
    revenue: float              # sum of delivered orders
    customers: int
    restaurants: int
    couriers_on_shift: int
    orders_by_status: list[StatusCount]
    top_restaurants: list[RestaurantRevenue]


class RestaurantStats(BaseModel):
    """GET /restaurants/{id}/stats (owner of the restaurant or admin)."""

    restaurant_id: int
    total_orders: int
    active_orders: int
    revenue: float
    average_order_value: Optional[float]
    average_rating: Optional[float]
    review_count: int
    orders_by_status: list[StatusCount]
    popular_items: list[PopularItem]
