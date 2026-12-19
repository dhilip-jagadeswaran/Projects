from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.security import hash_session_token
from app.config import get_settings
from app.db.models import User, UserSession, ensure_utc, utcnow
from app.db.session import get_db


def get_current_session(
    db: Session = Depends(get_db),
    session_cookie: str | None = Cookie(default=None, alias=get_settings().cookie_name),
) -> UserSession:
    """Resolve and validate the current active UserSession from the HTTP-only cookie."""
    if not session_cookie:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    token_hash = hash_session_token(session_cookie)
    session = db.scalar(select(UserSession).where(UserSession.token_hash == token_hash))
    if session is None or session.revoked_at is not None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired or revoked")

    if ensure_utc(session.expires_at) <= utcnow():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired")

    if not session.user or not session.user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account disabled")

    return session


def get_current_user(session: UserSession = Depends(get_current_session)) -> User:
    """Return the authenticated User."""
    return session.user


def require_admin(user: User = Depends(get_current_user)) -> User:
    """Require the authenticated user to hold the admin role."""
    if user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return user
