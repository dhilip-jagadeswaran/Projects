from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_session, get_current_user, require_admin
from app.auth.schemas import (
    CreateUserRequest,
    DevLoginRequest,
    LoginRequest,
    ResetPasswordRequest,
    UpdateLanguageRequest,
    UserOut,
)
from app.auth.security import (
    generate_session_token,
    hash_password,
    hash_session_token,
    login_rate_limiter,
    verify_password,
)
from app.config import get_settings
from app.db.models import User, UserSession, utcnow
from app.db.session import get_db

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _client_key(request: Request, username: str) -> str:
    ip = request.client.host if request.client else "unknown"
    return f"{ip}:{username.lower().strip()}"


def _issue_session_cookie(response: Response, db: Session, user: User) -> None:
    settings = get_settings()
    raw_token = generate_session_token()
    session = UserSession(
        user_id=user.id,
        token_hash=hash_session_token(raw_token),
        expires_at=utcnow() + timedelta(hours=settings.session_ttl_hours),
    )
    db.add(session)
    db.commit()
    response.set_cookie(
        key=settings.cookie_name,
        value=raw_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=settings.session_ttl_hours * 3600,
        path="/",
    )


@router.get("/dev-options")
def dev_options() -> dict[str, bool]:
    """Expose whether dev-only quick entry is enabled (never true in production)."""
    return {"dev_quick_login": get_settings().app_env == "development"}


@router.post("/dev-login", response_model=UserOut)
def dev_login(
    payload: DevLoginRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> User:
    """One-click login for local development only (APP_ENV=development)."""
    if get_settings().app_env != "development":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Dev quick login is disabled outside development mode",
        )
    user = db.scalar(
        select(User)
        .where(User.role == payload.role, User.is_active.is_(True))
        .order_by(User.created_at.asc())
    )
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No active user for role")
    _issue_session_cookie(response, db, user)
    return user


@router.post("/login", response_model=UserOut)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> User:
    """Authenticate user with username/password and set HTTP-only session cookie."""
    rate_key = _client_key(request, payload.username)
    if login_rate_limiter.is_blocked(rate_key):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed login attempts. Please wait a few minutes.",
        )

    user = db.scalar(select(User).where(User.username == payload.username.strip()))
    if user is None or not verify_password(payload.password, user.password_hash):
        login_rate_limiter.record_failure(rate_key)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account disabled")

    login_rate_limiter.clear(rate_key)
    _issue_session_cookie(response, db, user)
    return user


@router.post("/logout")
def logout(
    response: Response,
    session: UserSession = Depends(get_current_session),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Revoke current session and clear cookie."""
    settings = get_settings()
    session.revoked_at = utcnow()
    db.commit()
    response.delete_cookie(key=settings.cookie_name, path="/")
    return {"status": "logged_out"}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> User:
    """Return currently authenticated user profile."""
    return user


@router.patch("/me/language", response_model=UserOut)
def update_language(
    payload: UpdateLanguageRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    """Persist user's preferred UI language (en or ta)."""
    user.preferred_lang = payload.preferred_lang
    db.commit()
    db.refresh(user)
    return user


@router.get("/users", response_model=list[UserOut])
def list_users(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[User]:
    """List all accounts (admin only)."""
    return list(db.scalars(select(User).order_by(User.created_at.asc())))


@router.post("/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: CreateUserRequest,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> User:
    """Create a new user account (admin only)."""
    existing = db.scalar(select(User).where(User.username == payload.username.strip()))
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already exists")

    user = User(
        username=payload.username.strip(),
        display_name=payload.display_name.strip(),
        role=payload.role,
        preferred_lang=payload.preferred_lang,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.post("/users/{user_id}/reset-password")
def reset_password(
    user_id: str,
    payload: ResetPasswordRequest,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Reset a user's password and revoke their active sessions (admin only)."""
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    user.password_hash = hash_password(payload.password)
    now = utcnow()
    for sess in user.sessions:
        if sess.revoked_at is None:
            sess.revoked_at = now
    db.commit()
    return {"status": "password_reset"}
