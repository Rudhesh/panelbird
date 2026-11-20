import pytest
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import AsyncSession
from app.main import app
from app.core.database import get_db, async_session_maker
from app.core.security import hash_password
from app.models.user import User
import uuid


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


@pytest.fixture
async def db_session():
    async with async_session_maker() as session:
        yield session


@pytest.fixture
async def test_user(db_session: AsyncSession):
    user = User(
        email="test@example.com",
        password_hash=hash_password("testpassword123"),
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    yield user
    # Cleanup
    await db_session.delete(user)
    await db_session.commit()


class TestAuth:
    """Test authentication endpoints."""

    async def test_signup_success(self, client: AsyncClient):
        """Test successful user registration."""
        response = await client.post(
            "/api/v1/auth/signup",
            json={"email": "newuser@example.com", "password": "securepassword123"},
        )
        assert response.status_code == 201
        data = response.json()
        assert "access_token" in data
        assert data["token_type"] == "bearer"
        # Check cookie is set
        assert "pb_session" in response.cookies

    async def test_signup_duplicate_email(self, client: AsyncClient, test_user: User):
        """Test signup with existing email fails."""
        response = await client.post(
            "/api/v1/auth/signup",
            json={"email": test_user.email, "password": "anotherpassword123"},
        )
        assert response.status_code == 400
        assert "already registered" in response.json()["detail"]

    async def test_signup_invalid_email(self, client: AsyncClient):
        """Test signup with invalid email format."""
        response = await client.post(
            "/api/v1/auth/signup",
            json={"email": "not-an-email", "password": "password123"},
        )
        assert response.status_code == 422

    async def test_signup_short_password(self, client: AsyncClient):
        """Test signup with password too short."""
        response = await client.post(
            "/api/v1/auth/signup",
            json={"email": "test@example.com", "password": "short"},
        )
        assert response.status_code == 422

    async def test_login_success(self, client: AsyncClient, test_user: User):
        """Test successful login."""
        response = await client.post(
            "/api/v1/auth/login",
            json={"email": test_user.email, "password": "testpassword123"},
        )
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert "pb_session" in response.cookies

    async def test_login_wrong_password(self, client: AsyncClient, test_user: User):
        """Test login with incorrect password."""
        response = await client.post(
            "/api/v1/auth/login",
            json={"email": test_user.email, "password": "wrongpassword"},
        )
        assert response.status_code == 401
        assert "Invalid email or password" in response.json()["detail"]

    async def test_login_nonexistent_user(self, client: AsyncClient):
        """Test login with non-existent user."""
        response = await client.post(
            "/api/v1/auth/login",
            json={"email": "nonexistent@example.com", "password": "password123"},
        )
        assert response.status_code == 401

    async def test_me_authenticated(self, client: AsyncClient, test_user: User):
        """Test /me endpoint with valid session."""
        # First login
        login_response = await client.post(
            "/api/v1/auth/login",
            json={"email": test_user.email, "password": "testpassword123"},
        )
        assert login_response.status_code == 200

        # Then call /me - cookies should be sent automatically
        response = await client.get("/api/v1/auth/me")
        assert response.status_code == 200
        data = response.json()
        assert data["email"] == test_user.email
        assert "id" in data
        assert "created_at" in data

    async def test_me_unauthenticated(self, client: AsyncClient):
        """Test /me endpoint without session."""
        response = await client.get("/api/v1/auth/me")
        assert response.status_code == 401
        assert "Not authenticated" in response.json()["detail"]

    async def test_logout(self, client: AsyncClient, test_user: User):
        """Test logout clears session."""
        # Login first
        await client.post(
            "/api/v1/auth/login",
            json={"email": test_user.email, "password": "testpassword123"},
        )

        # Logout
        response = await client.post("/api/v1/auth/logout")
        assert response.status_code == 200
        assert "Logged out" in response.json()["message"]
        # Cookie should be cleared
        assert "pb_session" not in response.cookies or response.cookies["pb_session"] == ""

        # /me should now fail
        response = await client.get("/api/v1/auth/me")
        assert response.status_code == 401

    async def test_password_not_in_response(self, client: AsyncClient, test_user: User):
        """Ensure password hash is never returned in responses."""
        response = await client.post(
            "/api/v1/auth/login",
            json={"email": test_user.email, "password": "testpassword123"},
        )
        data = response.json()
        assert "password" not in str(data).lower()
        assert "hash" not in str(data).lower()

        response = await client.get("/api/v1/auth/me")
        data = response.json()
        assert "password" not in str(data).lower()
        assert "hash" not in str(data).lower()