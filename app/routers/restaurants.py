from typing import Annotated, Literal, Optional

from fastapi import APIRouter, Depends, Query

from app.database import SessionDep
from app.dependencies import CurrentUser, require_admin, require_roles
from app.schemas.restaurant import RestaurantCreate, RestaurantResponse, RestaurantUpdate
from app.schemas.stats import RestaurantStats
from app.services import restaurant_service, stats_service

# Reading is public. Creating and deleting: admin. Changing: admin or the restaurant's owner.
router = APIRouter(prefix="/restaurants", tags=["Restaurants"])


@router.get("", response_model=list[RestaurantResponse])
def list_restaurants(
    db: SessionDep,
    search: Annotated[Optional[str], Query(max_length=100)] = None,
    cuisine_type: Optional[str] = None,
    is_open: Optional[bool] = None,
    owner_id: Optional[int] = None,
    sort: Literal["name", "newest", "rating", "delivery_fee"] = "name",
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    """Search and filter: ?search=pizza&cuisine_type=Italian&is_open=true&sort=rating&limit=10&offset=0"""
    return restaurant_service.list_restaurants(db, search, cuisine_type, is_open, owner_id, sort, limit, offset)


@router.get("/cuisines", response_model=list[str])
def list_cuisines(db: SessionDep):
    """All cuisine types (for filter buttons)."""
    return restaurant_service.list_cuisines(db)


@router.post("", response_model=RestaurantResponse, status_code=201, dependencies=[Depends(require_admin)])
def create_restaurant(data: RestaurantCreate, db: SessionDep):
    return restaurant_service.create_restaurant(db, data)


@router.get("/{restaurant_id}", response_model=RestaurantResponse)
def get_restaurant(restaurant_id: int, db: SessionDep):
    return restaurant_service.get_restaurant(db, restaurant_id)


@router.patch(
    "/{restaurant_id}",
    response_model=RestaurantResponse,
    dependencies=[Depends(require_roles("owner", "admin"))],
)
def update_restaurant(restaurant_id: int, data: RestaurantUpdate, db: SessionDep, current_user: CurrentUser):
    """An owner can change only their own restaurant, and cannot change owner_id."""
    return restaurant_service.update_restaurant(db, restaurant_id, data, current_user)


@router.delete("/{restaurant_id}", status_code=204, dependencies=[Depends(require_admin)])
def delete_restaurant(restaurant_id: int, db: SessionDep):
    restaurant_service.delete_restaurant(db, restaurant_id)


@router.get(
    "/{restaurant_id}/stats",
    response_model=RestaurantStats,
    dependencies=[Depends(require_roles("owner", "admin"))],
)
def get_restaurant_stats(restaurant_id: int, db: SessionDep, current_user: CurrentUser):
    """Orders, revenue, rating and popular dishes. For the restaurant's owner or an admin."""
    return stats_service.restaurant_stats(db, restaurant_id, current_user)
