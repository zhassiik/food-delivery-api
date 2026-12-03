"""
Application settings.

Every setting is read from an environment variable (or from the .env file locally).
Secrets such as DATABASE_URL and SECRET_KEY never appear in the source code.
pydantic-settings checks the types: a missing or wrong value stops the app at startup
with a clear error, instead of failing later in the middle of a request.
"""

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Read the .env file; real environment variables (Render, tests) have priority over it
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str                      # DATABASE_URL
    secret_key: str                        # SECRET_KEY, signs the JWT tokens
    jwt_algorithm: str = "HS256"           # JWT_ALGORITHM
    access_token_expire_minutes: int = 60  # ACCESS_TOKEN_EXPIRE_MINUTES

    # Websites allowed to call the API from the browser, separated by commas
    cors_origins: str = "http://localhost:5173"

    # Password of the first admin created by "python -m app.seed"
    admin_password: str = "admin12345"

    @field_validator("database_url")
    @classmethod
    def use_postgresql_scheme(cls, value):
        # Hosting providers (Render, Neon) give "postgres://..." or "postgresql://...".
        # SQLAlchemy 2.1 uses the "psycopg" (v3) driver for a plain "postgresql://",
        # but we install psycopg2, so the driver is written into the address explicitly.
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                value = "postgresql+psycopg2://" + value[len(prefix):]
        return value

    @field_validator("secret_key")
    @classmethod
    def secret_key_is_long(cls, value):
        if len(value) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters long")
        return value

    @property
    def cors_origin_list(self):
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
