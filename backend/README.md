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

## Performance & database

- **Connection pool**: Tune `DB_POOL_SIZE` and `DB_MAX_OVERFLOW` in `.env` for your Supabase pooler limits and uvicorn worker count.
- **Indexes / rollups / archival**: See [docs/PERFORMANCE_DATABASE.md](docs/PERFORMANCE_DATABASE.md). Apply session-list indexes from [scripts/sql/001_training_sessions_list_indexes.sql](scripts/sql/001_training_sessions_list_indexes.sql) (staging first).
- **Event loop**: Gamification read endpoints and persona list offload blocking SQLAlchemy work to a thread pool; full leaderboard responses use a short in-process TTL cache.

## API Documentation

- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

## Architecture

- **[STRUCTURE.md](STRUCTURE.md)** — full backend layout, workers, workplace split
- **[app/features/README.md](app/features/README.md)** — catalog of every feature module (each folder has its own `README.md`)
- **[app/features/workplace/README.md](app/features/workplace/README.md)** — workplace API shell (Phase 1 + 2)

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

1. Create directory: `app/features/{feature_name}/` (add `README.md` describing the domain)
2. Add files: `routes.py`, `engine.py`, `data.py`, `dto.py`
3. Register router in `main.py` 
