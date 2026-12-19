import hashlib
import hmac
import secrets
from collections import defaultdict, deque
from datetime import timedelta

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from app.config import get_settings
from app.db.models import utcnow

_password_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored Argon2id hash."""
    try:
        return _password_hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def generate_session_token() -> str:
    """Generate a cryptographically random opaque session token."""
    return secrets.token_urlsafe(32)


def hash_session_token(token: str) -> str:
    """Hash a session token with HMAC-SHA256 before DB storage."""
    secret = get_settings().secret_key.encode("utf-8")
    return hmac.new(secret, token.encode("utf-8"), hashlib.sha256).hexdigest()


class LoginRateLimiter:
    """Simple sliding-window login rate limiter per client key."""

    def __init__(self, max_attempts: int = 10, window_seconds: int = 300) -> None:
        self.max_attempts = max_attempts
        self.window = timedelta(seconds=window_seconds)
        self._attempts: dict[str, deque] = defaultdict(deque)

    def _prune(self, key: str, now) -> None:
        cutoff = now - self.window
        bucket = self._attempts[key]
        while bucket and bucket[0] < cutoff:
            bucket.popleft()

    def is_blocked(self, key: str) -> bool:
        now = utcnow()
        self._prune(key, now)
        return len(self._attempts[key]) >= self.max_attempts

    def record_failure(self, key: str) -> None:
        now = utcnow()
        self._prune(key, now)
        self._attempts[key].append(now)

    def clear(self, key: str) -> None:
        self._attempts.pop(key, None)


login_rate_limiter = LoginRateLimiter()
