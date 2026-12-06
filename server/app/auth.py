"""Authentication: API key for the mobile app, session cookie for the web client"""
import hashlib
import hmac
import secrets
import time

from fastapi import Depends, HTTPException, Request, Security, status
from fastapi.security import APIKeyHeader

from app.config import settings

# API Key header configuration
api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)

SESSION_COOKIE_NAME = "ace_session"


def auth_disabled() -> bool:
    """Development mode: no API key and no web password configured."""
    return not settings.api_key and not settings.web_password


def web_login_configured() -> bool:
    return bool(settings.web_password and settings.session_secret)


def check_password(password: str) -> bool:
    return secrets.compare_digest(password.encode(), settings.web_password.encode())


def _sign(payload: str) -> str:
    return hmac.new(settings.session_secret.encode(), payload.encode(), hashlib.sha256).hexdigest()


def create_session_token() -> str:
    """Create a signed session token of the form '<expires_at>.<signature>'."""
    expires_at = int(time.time()) + settings.session_max_age_days * 24 * 3600
    payload = str(expires_at)
    return f"{payload}.{_sign(payload)}"


def verify_session_token(token: str | None) -> bool:
    if not token or not web_login_configured():
        return False
    payload, _, signature = token.partition(".")
    if not payload.isdigit() or not hmac.compare_digest(signature, _sign(payload)):
        return False
    return int(payload) > time.time()


async def verify_access(request: Request, api_key: str = Security(api_key_header)) -> str:
    """
    Accept either a valid X-API-Key header (mobile app) or a valid session cookie (web client).

    Authentication is skipped only when neither an API key nor a web password is configured.
    """
    if auth_disabled():
        return ""

    if api_key:
        if settings.api_key and secrets.compare_digest(api_key.encode(), settings.api_key.encode()):
            return "api_key"
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid API key")

    if verify_session_token(request.cookies.get(SESSION_COOKIE_NAME)):
        return "session"

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not authenticated. Log in or include 'X-API-Key' header.",
    )


# Dependency to use in protected routes
RequireAccess = Depends(verify_access)
