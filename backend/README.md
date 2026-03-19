# SalesNest Backend

FastAPI backend with feature-based architecture.

## Setup

1. Create a virtual environment:
```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

2. Install dependencies:
```bash
pip install -r requirements.txt
```

3. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your configuration
```

4. Run the development server (from `backend/`):

```bash
# Recommended if you use conda + project venv (avoids wrong torch / missing torchaudio):
./run_dev.sh

# Or, with venv activated:
python -m uvicorn main:app --reload
```

API will be available at http://localhost:8000

## Docker

Production image matches local voice setup:

- `pip install -r requirements.txt`
- **PyTorch + torchaudio** (CPU)
- **Silero VAD** downloaded at build time (`scripts/docker_preload_vad.py`)

```bash
docker build -t salesnest-backend .
docker run --rm -p 8000:8000 --env-file .env salesnest-backend
```

Use the **same `.env` as local** (OpenAI, Deepgram, Supabase DB, JWT secret, etc.). See repo root **`docs/DOCKER.md`**.

## API Documentation

- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

## Architecture

Feature-based structure:

```
app/
├── models/          # SQLAlchemy models
├── features/        # Feature modules
│   └── {feature}/
│       ├── routes.py   # API endpoints
│       ├── engine.py   # Business logic
│       ├── data.py     # Database operations
│       └── dto.py      # Data transfer objects
```

## Adding a New Feature

1. Create directory: `app/features/{feature_name}/`
2. Add files: `routes.py`, `engine.py`, `data.py`, `dto.py`
3. Register router in `main.py` 
