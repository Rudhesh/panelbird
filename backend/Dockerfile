FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Copy backend dependencies (pyproject.toml is in backend/ directory)
COPY backend/pyproject.toml .
RUN pip install --no-cache-dir -e ".[dev]"

# Copy only backend source code needed for the app
# NOTE: backend/.dockerignore excludes .env, __pycache__, etc.
COPY backend/app ./app

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]