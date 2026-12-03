from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError

from app.config import settings
from app.routers import auth, couriers, customers, menu_items, orders, restaurants, reviews, stats, users

app = FastAPI(
    title="Food Delivery Service API",
    description="Restaurants, menus, orders, couriers and reviews, with four roles: "
                "customer, restaurant owner, courier and admin. "
                "PostgreSQL + SQLAlchemy 2.x + Alembic. Log in with the Authorize button (JWT Bearer tokens).",
    version="5.0.0",
)

# CORS: the browser lets a website call this API only if the website's origin is in this list.
# The HTML/JS frontend runs on another origin (localhost:5173 locally, *.vercel.app online).
# CORS is a browser rule, NOT a permission check: every endpoint still checks the JWT and the role.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(IntegrityError)
def integrity_error_handler(request: Request, exc: IntegrityError):
    """Two requests at the same moment can pass the service checks (e.g. "email is free"),
    but the database UNIQUE / FOREIGN KEY constraints still stop the second one.
    Answer 409 instead of a 500 server error."""
    return JSONResponse(status_code=409, content={"detail": "The data conflicts with existing records"})


# Connect all routers to the application.
# Tables are NOT created here: run "alembic upgrade head" once before starting the server.
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(restaurants.router)
app.include_router(menu_items.router)
app.include_router(customers.router)
app.include_router(orders.router)
app.include_router(couriers.router)
app.include_router(reviews.router)
app.include_router(stats.router)


@app.get("/", tags=["Root"])
def root():
    return {"message": "Food Delivery Service API is running. Open /docs to test it."}


@app.get("/health", tags=["Health"])
def health():
    return {"status": "ok"}
