"""Business logic for menu items. Changes are allowed to admins and to the restaurant's owner."""

from fastapi import HTTPException
from sqlalchemy import select

from app.models import MenuItem
from app.services import order_service, restaurant_service


def get_menu_item(db, menu_item_id):
    """Return the menu item or raise 404 if it does not exist."""
    menu_item = db.get(MenuItem, menu_item_id)
    if menu_item is None:
        raise HTTPException(status_code=404, detail=f"Menu item with id {menu_item_id} not found")
    return menu_item


def list_menu_items(db, restaurant_id, is_available=None, category=None):
    restaurant_service.get_restaurant(db, restaurant_id)  # 404 if the restaurant does not exist

    query = select(MenuItem).where(MenuItem.restaurant_id == restaurant_id)
    if is_available is not None:
        query = query.where(MenuItem.is_available == is_available)
    if category:
        query = query.where(MenuItem.category == category)
    return db.scalars(query.order_by(MenuItem.category, MenuItem.id)).all()


def create_menu_item(db, restaurant_id, data, current_user):
    restaurant = restaurant_service.get_restaurant(db, restaurant_id)
    restaurant_service.check_can_manage(restaurant, current_user)

    menu_item = MenuItem(restaurant_id=restaurant_id, **data.model_dump())
    db.add(menu_item)
    db.commit()
    db.refresh(menu_item)
    return menu_item


def update_menu_item(db, menu_item_id, data, current_user):
    menu_item = get_menu_item(db, menu_item_id)
    restaurant_service.check_can_manage(menu_item.restaurant, current_user)

    for field, value in data.model_dump(exclude_none=True).items():
        setattr(menu_item, field, value)
    db.commit()
    db.refresh(menu_item)
    return menu_item


def delete_menu_item(db, menu_item_id, current_user):
    menu_item = get_menu_item(db, menu_item_id)
    restaurant_service.check_can_manage(menu_item.restaurant, current_user)

    if order_service.menu_item_in_active_order(db, menu_item_id):
        raise HTTPException(status_code=409, detail="Cannot delete menu item: it is used in an active order")

    # Old (finished) orders keep the item's name and price; their menu_item_id becomes NULL
    db.delete(menu_item)
    db.commit()
