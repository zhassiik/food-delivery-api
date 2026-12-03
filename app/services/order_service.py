"""
Business logic for orders.

The routers only receive the request and call these functions.
All order rules live here: who may see an order, who may change its status,
the total price, the delivery fee and the courier rules.

    customer  places orders, sees and cancels their own orders, reviews delivered ones
    owner     sees the orders of their restaurants, confirms / prepares / cancels them
    courier   takes a ready order, picks it up ("delivering") and delivers it
    admin     can do everything
"""

from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select

from app.models import Courier, Customer, MenuItem, Order, OrderItem, OrderStatusHistory, Restaurant

# Which status can follow which status. Anything not listed (e.g. moving backward) is refused.
ALLOWED_TRANSITIONS = {
    "pending": ["confirmed", "cancelled"],
    "confirmed": ["preparing", "cancelled"],
    "preparing": ["delivering"],
    "delivering": ["delivered"],
    "delivered": [],  # final status
    "cancelled": [],  # final status
}

# Which role may move an order INTO which status (on top of owning the order).
# Deny by default: a role that is not listed for a status cannot set it.
STATUSES_BY_ROLE = {
    "customer": ["cancelled"],
    "owner": ["confirmed", "preparing", "cancelled"],
    "courier": ["delivering", "delivered"],
    "admin": ["confirmed", "preparing", "delivering", "delivered", "cancelled"],
}

# Orders in these statuses are still "in progress"
ACTIVE_STATUSES = ["pending", "confirmed", "preparing", "delivering"]

# Orders in these statuses can never change again
FINAL_STATUSES = ["delivered", "cancelled"]

# A courier can take an order only while the restaurant is working on it
STATUSES_FOR_COURIER = ["confirmed", "preparing"]


# ---------- Reading orders ----------

def get_order(db, order_id):
    """Return the order or raise 404 if it does not exist."""
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail=f"Order with id {order_id} not found")
    return order


def is_related(order, user):
    """Ownership: is this order one of "my" orders for this user?"""
    if user.role == "admin":
        return True
    if user.role == "customer":
        return order.customer_id == user.customer_id
    if user.role == "owner":
        return order.restaurant.owner_id == user.id
    if user.role == "courier":
        return user.courier is not None and order.courier_id == user.courier.id
    return False


def check_order_access(order, current_user):
    """403 if the user has nothing to do with this order."""
    if not is_related(order, current_user):
        raise HTTPException(status_code=403, detail="You can access only your own orders")


def get_orders(db, current_user, status=None, customer_id=None, restaurant_id=None,
               courier_id=None, limit=50, offset=0):
    """Orders visible to the user, newest first, with optional filters.

    The role decides the base list, so a filter can never show someone else's orders.
    """
    query = select(Order)
    if current_user.role == "customer":
        query = query.where(Order.customer_id == current_user.customer_id)
    elif current_user.role == "owner":
        query = query.join(Restaurant).where(Restaurant.owner_id == current_user.id)
    elif current_user.role == "courier":
        courier_profile_id = current_user.courier.id if current_user.courier else -1
        query = query.where(Order.courier_id == courier_profile_id)

    if status is not None:
        query = query.where(Order.status == status.value)
    if customer_id is not None:
        query = query.where(Order.customer_id == customer_id)
    if restaurant_id is not None:
        query = query.where(Order.restaurant_id == restaurant_id)
    if courier_id is not None:
        query = query.where(Order.courier_id == courier_id)

    return db.scalars(query.order_by(Order.id.desc()).limit(limit).offset(offset)).all()


def get_available_orders(db, current_user):
    """For couriers: orders that a restaurant is working on and that nobody delivers yet."""
    courier = current_user.courier
    if courier is None:
        raise HTTPException(status_code=404, detail="This account has no courier profile")
    query = (
        select(Order)
        .where(Order.status.in_(STATUSES_FOR_COURIER), Order.courier_id.is_(None))
        .order_by(Order.id)
    )
    return db.scalars(query).all()


# ---------- Creating an order ----------

def create_order(db, order_data, current_user):
    """Validate a new order, calculate the total price and save it."""

    # 0. Who is the order for? A customer orders for themselves; an admin must say which customer.
    if current_user.role == "admin":
        if order_data.customer_id is None:
            raise HTTPException(status_code=400, detail="customer_id is required when an admin creates an order")
        customer_id = order_data.customer_id
    elif current_user.role == "customer":
        if order_data.customer_id is not None and order_data.customer_id != current_user.customer_id:
            raise HTTPException(status_code=403, detail="You can create orders only for yourself")
        customer_id = current_user.customer_id
    else:
        raise HTTPException(status_code=403, detail="Only customers can place orders")

    # 1. The customer must exist
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(status_code=404, detail=f"Customer with id {customer_id} not found")

    # 2. The restaurant must exist and be open
    restaurant = db.get(Restaurant, order_data.restaurant_id)
    if restaurant is None:
        raise HTTPException(status_code=404, detail=f"Restaurant with id {order_data.restaurant_id} not found")
    if not restaurant.is_open:
        raise HTTPException(status_code=409, detail=f"Restaurant '{restaurant.name}' is closed and cannot accept orders")

    # 3. Check every item and calculate the price of the food
    order_items = []
    used_menu_item_ids = set()
    items_total = Decimal("0")

    for item in order_data.items:
        if item.menu_item_id in used_menu_item_ids:
            raise HTTPException(
                status_code=400,
                detail=f"Menu item {item.menu_item_id} appears more than once. Increase its quantity instead",
            )
        used_menu_item_ids.add(item.menu_item_id)

        menu_item = db.get(MenuItem, item.menu_item_id)
        if menu_item is None:
            raise HTTPException(status_code=404, detail=f"Menu item with id {item.menu_item_id} not found")
        if menu_item.restaurant_id != restaurant.id:
            raise HTTPException(
                status_code=400,
                detail=f"Menu item {item.menu_item_id} does not belong to restaurant {restaurant.id}. "
                       "All items in one order must be from the same restaurant",
            )
        if not menu_item.is_available:
            raise HTTPException(status_code=409, detail=f"Menu item '{menu_item.name}' is currently not available")

        subtotal = menu_item.price * item.quantity
        items_total += subtotal
        # Save name and price now, so the order stays correct if the menu changes later
        order_items.append(OrderItem(
            menu_item_id=menu_item.id,
            name=menu_item.name,
            quantity=item.quantity,
            unit_price=menu_item.price,
            subtotal=subtotal,
        ))

    # 4. The restaurant's minimum order amount
    if items_total < restaurant.min_order_amount:
        raise HTTPException(
            status_code=400,
            detail=f"The minimum order at '{restaurant.name}' is {restaurant.min_order_amount:.2f} ₸. "
                   f"Your food costs {items_total:.2f} ₸",
        )

    # 5. Save the order, its items and the first history record in ONE transaction
    order = Order(
        customer_id=customer.id,
        restaurant_id=restaurant.id,
        delivery_fee=restaurant.delivery_fee,
        total_price=items_total + restaurant.delivery_fee,
        delivery_address=order_data.delivery_address or customer.address,
        status="pending",
        items=order_items,
        status_history=[OrderStatusHistory(old_status=None, new_status="pending", changed_by_id=current_user.id)],
    )
    db.add(order)
    db.commit()
    db.refresh(order)
    return order


# ---------- Changing the status ----------

def change_order_status(db, order_id, new_status, current_user):
    """Move an order to a new status: 1) is it your order  2) may your role do this  3) is the move allowed."""
    order = get_order(db, order_id)
    current_status = order.status
    new_status = new_status.value  # Enum -> plain string, e.g. "confirmed"

    # 1. Ownership
    check_order_access(order, current_user)

    # 2. Role
    if new_status not in STATUSES_BY_ROLE.get(current_user.role, []):
        allowed = STATUSES_BY_ROLE.get(current_user.role, [])
        raise HTTPException(
            status_code=403,
            detail=f"A {current_user.role} cannot set the status '{new_status}'. Allowed: {allowed}",
        )

    # 3. Business rules of the status machine (409 = the request conflicts with the order's state)
    if current_status in FINAL_STATUSES:
        raise HTTPException(status_code=409, detail=f"Order {order_id} is already '{current_status}' and can no longer be changed")
    if new_status == current_status:
        raise HTTPException(status_code=409, detail=f"Order {order_id} already has status '{current_status}'")
    if new_status == "cancelled" and current_status in ["preparing", "delivering"]:
        raise HTTPException(status_code=409, detail=f"Order {order_id} cannot be cancelled because it is already '{current_status}'")
    allowed_next = ALLOWED_TRANSITIONS[current_status]
    if new_status not in allowed_next:
        raise HTTPException(
            status_code=409,
            detail=f"Invalid status transition: '{current_status}' -> '{new_status}'. Allowed next statuses: {allowed_next}",
        )
    # A courier must be assigned before the order can leave the restaurant
    if new_status == "delivering" and order.courier_id is None:
        raise HTTPException(status_code=409, detail=f"Order {order_id} has no courier yet")

    # Change the status and record who did it, in ONE commit
    order.status = new_status
    order.status_history.append(
        OrderStatusHistory(old_status=current_status, new_status=new_status, changed_by_id=current_user.id)
    )
    db.commit()
    db.refresh(order)
    return order


# ---------- Courier ----------

def assign_courier(db, order_id, courier_id, current_user):
    """PUT /orders/{id}/courier. An admin assigns any courier; a courier takes the order for themselves."""
    order = get_order(db, order_id)

    if current_user.role == "admin":
        if courier_id is None:
            raise HTTPException(status_code=400, detail="courier_id is required")
        courier = db.get(Courier, courier_id)
        if courier is None:
            raise HTTPException(status_code=404, detail=f"Courier with id {courier_id} not found")
    elif current_user.role == "courier":
        courier = current_user.courier
        if courier is None:
            raise HTTPException(status_code=404, detail="This account has no courier profile")
        if courier_id is not None and courier_id != courier.id:
            raise HTTPException(status_code=403, detail="A courier can take orders only for themselves")
    else:
        raise HTTPException(status_code=403, detail="Only couriers and administrators can assign couriers")

    if order.status not in STATUSES_FOR_COURIER:
        raise HTTPException(
            status_code=409,
            detail=f"Order {order_id} is '{order.status}'. A courier can be assigned only when it is {STATUSES_FOR_COURIER}",
        )
    if order.courier_id is not None:
        raise HTTPException(status_code=409, detail=f"Order {order_id} already has a courier")
    if not courier.is_available:
        raise HTTPException(status_code=409, detail=f"Courier '{courier.name}' is not on shift")
    # One courier delivers only one order at a time
    if courier_has_active_order(db, courier.id):
        raise HTTPException(status_code=409, detail=f"Courier '{courier.name}' is busy with another order")

    order.courier_id = courier.id
    db.commit()
    db.refresh(order)
    return order


# ---------- Deleting an order ----------

def delete_order(db, order_id):
    """Delete an order. Only finished (delivered or cancelled) orders can be deleted."""
    order = get_order(db, order_id)
    if order.status in ACTIVE_STATUSES:
        raise HTTPException(
            status_code=409,
            detail=f"Order {order_id} is still active ('{order.status}'). Only delivered or cancelled orders can be deleted",
        )
    db.delete(order)  # its items and history are deleted too (cascade)
    db.commit()


# ---------- Helpers used by other services before deleting ----------

def _exists(db, query):
    return db.scalar(query.limit(1)) is not None


def restaurant_has_active_orders(db, restaurant_id):
    return _exists(db, select(Order.id).where(Order.restaurant_id == restaurant_id, Order.status.in_(ACTIVE_STATUSES)))


def customer_has_active_orders(db, customer_id):
    return _exists(db, select(Order.id).where(Order.customer_id == customer_id, Order.status.in_(ACTIVE_STATUSES)))


def courier_has_active_order(db, courier_id):
    return _exists(db, select(Order.id).where(Order.courier_id == courier_id, Order.status.in_(ACTIVE_STATUSES)))


def menu_item_in_active_order(db, menu_item_id):
    query = (
        select(OrderItem.id)
        .join(Order)
        .where(OrderItem.menu_item_id == menu_item_id, Order.status.in_(ACTIVE_STATUSES))
    )
    return _exists(db, query)
