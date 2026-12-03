"""
Database connection: engine, sessions, the Base class of all models,
and SessionDep, the dependency that gives every request its own session.
"""

from typing import Annotated

from fastapi import Depends
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings

# The engine manages the connections to PostgreSQL.
# pool_pre_ping=True checks a connection before using it: a cloud database (Neon)
# closes idle connections, and without this check the first request after a pause would fail.
engine = create_engine(settings.database_url, pool_pre_ping=True)

# Every request gets its own session (a "conversation" with the database)
SessionLocal = sessionmaker(bind=engine, autoflush=False)


class Base(DeclarativeBase):
    """All database models inherit from this class."""
    pass


def get_db():
    """FastAPI dependency: open a session for one request and always close it afterwards."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Use it in a route as:  def my_route(db: SessionDep): ...
SessionDep = Annotated[Session, Depends(get_db)]
