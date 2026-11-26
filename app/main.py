from fastapi import FastAPI

from app.routers import auth, couriers, customers, menu_items, orders, restaurants, reviews

app = FastAPI(
    title="Food Delivery Service API",
    description="A simple university project: restaurants, menus, customers, couriers, orders and reviews. "
                "Data is stored in PostgreSQL using SQLAlchemy; the schema is managed by Alembic. "
                "Log in with the Authorize button (JWT Bearer tokens).",
    version="3.0.0",
)

# Connect all routers to the application.
# Tables are NOT created here: run "alembic upgrade head" once before starting the server.
app.include_router(auth.router)
app.include_router(restaurants.router)
app.include_router(menu_items.router)
app.include_router(customers.router)
app.include_router(orders.router)
app.include_router(couriers.router)
app.include_router(reviews.router)


@app.get("/", tags=["Root"])
def root():
    return {"message": "Food Delivery Service API is running. Open /docs to test it."}


@app.get("/health", tags=["Health"])
def health():
    return {"status": "ok"}
