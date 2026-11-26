# Import every model here, so SQLAlchemy and Alembic know about all tables
from app.models.courier import Courier
from app.models.customer import Customer
from app.models.menu_item import MenuItem
from app.models.order import Order, OrderItem
from app.models.order_status_history import OrderStatusHistory
from app.models.restaurant import Restaurant
from app.models.review import Review
from app.models.user import User
