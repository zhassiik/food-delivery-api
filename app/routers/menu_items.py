from typing import Optional

from fastapi import APIRouter, Depends

from app.database import SessionDep
from app.dependencies import CurrentUser, require_roles
from app.schemas.menu_item import MenuItemCreate, MenuItemResponse, MenuItemUpdate
from app.services import menu_item_service

# Reading the menu is public; changing it is for admins and the restaurant's owner.
# No prefix: this router has two kinds of paths
#   /restaurants/{restaurant_id}/menu-items  -> items of one restaurant
#   /menu-items/{menu_item_id}               -> one specific item
router = APIRouter(tags=["Menu Items"])

staff_only = [Depends(require_roles("owner", "admin"))]


@router.post("/restaurants/{restaurant_id}/menu-items", response_model=MenuItemResponse, status_code=201,
             dependencies=staff_only)
def add_menu_item(restaurant_id: int, data: MenuItemCreate, db: SessionDep, current_user: CurrentUser):
    return menu_item_service.create_menu_item(db, restaurant_id, data, current_user)


@router.get("/restaurants/{restaurant_id}/menu-items", response_model=list[MenuItemResponse])
def list_menu_items(restaurant_id: int, db: SessionDep, is_available: Optional[bool] = None,
                    category: Optional[str] = None):
    """The menu of one restaurant, grouped by category. Filters: ?is_available=true&category=Pizza"""
    return menu_item_service.list_menu_items(db, restaurant_id, is_available, category)


@router.get("/menu-items/{menu_item_id}", response_model=MenuItemResponse)
def get_menu_item(menu_item_id: int, db: SessionDep):
    return menu_item_service.get_menu_item(db, menu_item_id)


@router.patch("/menu-items/{menu_item_id}", response_model=MenuItemResponse, dependencies=staff_only)
def update_menu_item(menu_item_id: int, data: MenuItemUpdate, db: SessionDep, current_user: CurrentUser):
    return menu_item_service.update_menu_item(db, menu_item_id, data, current_user)


@router.delete("/menu-items/{menu_item_id}", status_code=204, dependencies=staff_only)
def delete_menu_item(menu_item_id: int, db: SessionDep, current_user: CurrentUser):
    menu_item_service.delete_menu_item(db, menu_item_id, current_user)
