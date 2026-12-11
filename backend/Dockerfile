FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Copy backend dependencies (build context = backend/)
COPY pyproject.toml .
COPY alembic.ini .
COPY alembic alembic
RUN pip install --no-cache-dir -e .

# Copy only backend source code needed for the app
COPY app app

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]