FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY pyproject.toml .
RUN pip install --no-cache-dir psycopg2-binary fastapi uvicorn sqlalchemy[asyncio] asyncpg alembic pydantic pydantic-settings python-jose passlib bcrypt cryptography polars pymongo motor httpx email-validator python-dotenv

COPY . .

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]