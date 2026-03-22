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
This includes **voice stack** deps (`torch`, `torchaudio`, `numpy`, `aiohttp`) for Silero VAD and STT. `torchaudio` is required by the Silero hub loader. First install may download large wheels; ensure disk space and network access for `torch.hub` on first voice connection.

3. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your configuration
```

4. Run the development server:
```bash
uvicorn main:app --reload
```

API will be available at http://localhost:8000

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
