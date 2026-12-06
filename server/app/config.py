"""Application configuration"""
import os

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings"""

    database_url: str = os.getenv(
        "DATABASE_URL", "postgresql://ace_user:ace_password@localhost:5432/ace_checkin"
    )
    environment: str = os.getenv("ENVIRONMENT", "development")
    debug: bool = environment == "development"
    api_key: str = os.getenv("API_KEY", "")
    # Web client login: shared front-desk password and the secret used to sign session cookies
    web_password: str = os.getenv("WEB_PASSWORD", "")
    session_secret: str = os.getenv("SESSION_SECRET", "")
    session_max_age_days: int = int(os.getenv("SESSION_MAX_AGE_DAYS", "30"))
    # Timezone used to decide what "today" means at the club
    club_timezone: str = os.getenv("CLUB_TIMEZONE", "Europe/Athens")

    class Config:
        env_file = ".env"


settings = Settings()
