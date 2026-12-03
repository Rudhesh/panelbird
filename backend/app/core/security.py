import secrets
from datetime import datetime, timedelta, timezone
from typing import Any
from cryptography.fernet import Fernet
from passlib.context import CryptContext
from jose import jwt, JWTError
from app.core.config import get_settings


pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

_settings = get_settings()
_fernet = Fernet(_settings.encryption_key.encode())


def hash_password(password: str) -> str:
    """Hash a password using bcrypt."""
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a password against its hash."""
    return pwd_context.verify(plain_password, hashed_password)


def encrypt_data(data: str) -> str:
    """Encrypt sensitive data (e.g., database credentials) using Fernet."""
    return _fernet.encrypt(data.encode()).decode()


def decrypt_data(encrypted_data: str) -> str:
    """Decrypt sensitive data."""
    return _fernet.decrypt(encrypted_data.encode()).decode()


def create_access_token(data: dict[str, Any], expires_delta: timedelta | None = None) -> str:
    """Create a JWT access token."""
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=15))
    to_encode.update({"exp": expire, "type": "access"})
    return jwt.encode(to_encode, _settings.secret_key, algorithm="HS256")


def create_refresh_token(data: dict[str, Any], expires_delta: timedelta | None = None) -> str:
    """Create a JWT refresh token."""
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(days=30))
    to_encode.update({"exp": expire, "type": "refresh"})
    return jwt.encode(to_encode, _settings.secret_key, algorithm="HS256")


def decode_token(token: str) -> dict[str, Any] | None:
    """Decode and validate a JWT token."""
    try:
        payload = jwt.decode(token, _settings.secret_key, algorithms=["HS256"])
        return payload
    except JWTError:
        return None


def generate_session_id() -> str:
    """Generate a cryptographically secure session ID."""
    return secrets.token_urlsafe(32)


def create_session_token(user_id: str) -> str:
    """Create a session token (JWT with user_id) matching configured session_max_age."""
    return create_access_token(
        {"sub": user_id, "sid": generate_session_id()},
        expires_delta=timedelta(seconds=_settings.session_max_age),
    )


def verify_session_token(token: str) -> str | None:
    """Verify a session token and return user_id if valid."""
    payload = decode_token(token)
    if not payload or payload.get("type") != "access":
        return None
    return payload.get("sub")


def mask_connection_string(conn_str: str) -> str:
    """Mask credentials in a MongoDB connection string for display."""
    # mongodb://user:pass@host:port/db -> mongodb://user:***@host:port/db
    import re
    return re.sub(r'(://[^:]+:)[^@]+(@)', r'\1***\2', conn_str)