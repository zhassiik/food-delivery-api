"""
Business logic for orders.

The routers only receive the request and call these functions.
All order rules (validation, total price, status changes) live here.
"""

from decimal import Decimal

from fastapi import HTTPException

from app.models import Courier, Customer, MenuItem, Order, OrderItem, OrderStatusHistory, Restaurant

# Which status can follow which status.
# Statuses not listed as a "next" status are not allowed (e.g. moving backward).
ALLOWED_TRANSITIONS = {
    "pending": ["confirmed", "cancelled"],
    "confirmed": ["preparing", "cancelled"],
    "preparing": ["delivering"],
    "delivering": ["delivered"],
    "delivered": [],  # final status
    "cancelled": [],  # final status
}

# Orders in these statuses are still "in progress"
ACTIVE_STATUSES = ["pending", "confirmed", "preparing", "delivering"]

# Orders in these statuses can never change again
FINAL_STATUSES = ["delivered", "cancelled"]


# ---------- Reading orders ----------

def get_order(db, order_id):
    """Return the order or raise 404 if it does not exist."""
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail=f"Order with id {order_id} not found")
    return order


def check_order_access(order, current_user):
    """An admin can access every order; a customer user only their own orders (403 otherwise)."""
    if current_user.role != "admin" and order.customer_id != current_user.customer_id:
        raise HTTPException(status_code=403, detail="You can access only your own orders")


def get_orders(db, status=None, customer_id=None, restaurant_id=None, courier_id=None):
    """Return all orders, optionally filtered by status, customer, restaurant or courier."""
    query = db.query(Order)
    if status is not None:
        query = query.filter(Order.status == status.value)
    if customer_id is not None:
        query = query.filter(Order.customer_id == customer_id)
    if restaurant_id is not None:
        query = query.filter(Order.restaurant_id == restaurant_id)
    if courier_id is not None:
        query = query.filter(Order.courier_id == courier_id)
    return query.order_by(Order.id).all()


# ---------- Creating an order ----------

def create_order(db, order_data, current_user):
    """Validate a new order, calculate the total price and save it."""

    # 0. Who is the order for?
    #    A customer user always orders for themselves; an admin must say which customer.
    if current_user.role == "admin":
        if order_data.customer_id is None:
            raise HTTPException(status_code=400, detail="customer_id is required when an admin creates an order")
        customer_id = order_data.customer_id
    else:
        if order_data.customer_id is not None and order_data.customer_id != current_user.customer_id:
            raise HTTPException(status_code=403, detail="You can create orders only for yourself")
        customer_id = current_user.customer_id

    # 1. The customer must exist
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(status_code=404, detail=f"Customer with id {customer_id} not found")

    # 2. The restaurant must exist and be open
    restaurant = db.get(Restaurant, order_data.restaurant_id)
    if restaurant is None:
        raise HTTPException(status_code=404, detail=f"Restaurant with id {order_data.restaurant_id} not found")
    if not restaurant.is_open:
        raise HTTPException(
            status_code=409,
            detail=f"Restaurant '{restaurant.name}' is closed and cannot accept orders",
        )

    # 3. Check every item and calculate the total price
    order_items = []
    used_menu_item_ids = []
    total_price = Decimal("0")

    for item in order_data.items:
        if item.menu_item_id in used_menu_item_ids:
            raise HTTPException(
                status_code=400,
                detail=f"Menu item {item.menu_item_id} appears more than once. Increase its quantity instead",
            )
        used_menu_item_ids.append(item.menu_item_id)

        menu_item = db.get(MenuItem, item.menu_item_id)
        if menu_item is None:
            raise HTTPException(status_code=404, detail=f"Menu item with id {item.menu_item_id} not found")

        # All items must come from the restaurant of this order
        if menu_item.restaurant_id != order_data.restaurant_id:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Menu item {item.menu_item_id} does not belong to restaurant "
                    f"{order_data.restaurant_id}. All items in one order must be from the same restaurant"
                ),
            )

        if not menu_item.is_available:
            raise HTTPException(status_code=409, detail=f"Menu item '{menu_item.name}' is currently not available")

        subtotal = menu_item.price * item.quantity
        total_price = total_price + subtotal

        # Save name and price now, so the order stays correct if the menu changes later
        order_items.append(OrderItem(
            menu_item_id=menu_item.id,
            name=menu_item.name,
            quantity=item.quantity,
            unit_price=menu_item.price,
            subtotal=subtotal,
        ))

    # 4. Use the customer's address if no delivery address was given
    delivery_address = order_data.delivery_address
    if delivery_address is None:
        delivery_address = customer.address

    # 5. Save the order and its items in ONE transaction, with status "pending"
    order = Order(
        customer_id=customer.id,
        restaurant_id=restaurant.id,
        total_price=total_price,
        delivery_address=delivery_address,
        status="pending",
        items=order_items,
        # The first record of the status history
        status_history=[OrderStatusHistory(old_status=None, new_status="pending")],
    )
    db.add(order)
    db.commit()
    db.refresh(order)
    return order


# ---------- Changing the status ----------

def change_order_status(db, order_id, new_status, current_user):
    """Move an order to a new status if the transition is allowed."""
    order = get_order(db, order_id)
    current_status = order.status
    new_status = new_status.value  # Enum -> plain string, e.g. "confirmed"

    # A customer may only cancel their own order; every other status change is done by an admin
    if current_user.role != "admin":
        check_order_access(order, current_user)
        if new_status != "cancelled":
            raise HTTPException(status_code=403, detail="Customers can only cancel their orders")

    if current_status in FINAL_STATUSES:
        raise HTTPException(
            status_code=409,
            detail=f"Order {order_id} is already '{current_status}' and can no longer be changed",
        )

    if new_status == current_status:
        raise HTTPException(status_code=409, detail=f"Order {order_id} already has status '{current_status}'")

    if new_status == "cancelled" and current_status in ["preparing", "delivering"]:
        raise HTTPException(
            status_code=409,
            detail=f"Order {order_id} cannot be cancelled because it is already '{current_status}'",
        )

    allowed_next = ALLOWED_TRANSITIONS[current_status]
    if new_status not in allowed_next:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Invalid status transition: '{current_status}' -> '{new_status}'. "
                f"Allowed next statuses: {allowed_next}"
            ),
        )

    # A courier must be assigned before the order can leave the restaurant
    if new_status == "delivering" and order.courier_id is None:
        raise HTTPException(
            status_code=409,
            detail=f"Order {order_id} has no courier. Assign one with PATCH /orders/{order_id}/assign-courier",
        )

    # Change the status and save the change in the history, in ONE commit
    order.status = new_status
    order.status_history.append(OrderStatusHistory(old_status=current_status, new_status=new_status))
    db.commit()
    db.refresh(order)
    return order


# ---------- Courier and history ----------

# A courier can be assigned only while the restaurant is working on the order
STATUSES_FOR_COURIER = ["confirmed", "preparing"]


def assign_courier(db, order_id, courier_id):
    """Give the order to a courier who is working today and is not busy with another order."""
    order = get_order(db, order_id)

    if order.status not in STATUSES_FOR_COURIER:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Order {order_id} is '{order.status}'. "
                f"A courier can be assigned only when the order is {STATUSES_FOR_COURIER}"
            ),
        )

    if order.courier_id is not None:
        raise HTTPException(status_code=409, detail=f"Order {order_id} already has courier {order.courier_id}")

    courier = db.get(Courier, courier_id)
    if courier is None:
        raise HTTPException(status_code=404, detail=f"Courier with id {courier_id} not found")

    if not courier.is_available:
        raise HTTPException(status_code=409, detail=f"Courier '{courier.name}' is not working now")

    # One courier delivers only one order at a time
    if courier_has_active_order(db, courier_id):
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
            detail=(
                f"Order {order_id} is still active ('{order.status}'). "
                "Only delivered or cancelled orders can be deleted"
            ),
        )
    # Its order items are deleted too (cascade)
    db.delete(order)
    db.commit()


# ---------- Helpers used by other services before deleting ----------

def restaurant_has_active_orders(db, restaurant_id):
    order = (
        db.query(Order)
        .filter(Order.restaurant_id == restaurant_id, Order.status.in_(ACTIVE_STATUSES))
        .first()
    )
    return order is not None


def customer_has_active_orders(db, customer_id):
    order = (
        db.query(Order)
        .filter(Order.customer_id == customer_id, Order.status.in_(ACTIVE_STATUSES))
        .first()
    )
    return order is not None


def courier_has_active_order(db, courier_id):
    order = (
        db.query(Order)
        .filter(Order.courier_id == courier_id, Order.status.in_(ACTIVE_STATUSES))
        .first()
    )
    return order is not None


def menu_item_in_active_order(db, menu_item_id):
    order_item = (
        db.query(OrderItem)
        .join(Order)
        .filter(OrderItem.menu_item_id == menu_item_id, Order.status.in_(ACTIVE_STATUSES))
        .first()
    )
    return order_item is not None
