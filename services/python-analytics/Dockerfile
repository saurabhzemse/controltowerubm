FROM python:3.11-slim

# COPILOT PROMPT:
# Dockerfile for FastAPI analytics service.
# Use python:3.11-slim
# Install dependencies from requirements.txt
# Expose port 8000
# Run with uvicorn main:app --host 0.0.0.0 --port 8000

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
