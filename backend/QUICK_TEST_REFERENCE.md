# Quick Test Reference - Perplexity Integration

## 🚀 Fastest Test (Direct Provider)

```python
# Create test_direct.py
import asyncio
from app.ai.perplexity_provider import PerplexityProvider
from app.config import settings

async def test():
    provider = PerplexityProvider()
    response = await provider.research_person("Sai Mukesh Reddy Vancha")
    data = provider.extract_persona_json(response)
    print(data)

asyncio.run(test())
```

**Run:** `python test_direct.py`

---

## 🔌 Full API Test

### Step 1: Start Server
```bash
cd backend
uvicorn main:app --reload
```

### Step 2: Get Auth Token
```bash
curl -X POST http://localhost:8000/api/auth/signin \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"yourpass"}'
```

### Step 3: Call Research Endpoint
```bash
curl -X POST http://localhost:8000/api/personas/research \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Sai Mukesh Reddy Vancha"}'
```

---

## ✅ Success Response

```json
{
  "full_name": "...",
  "headline_or_title": "...",
  "current_roles": [...],
  "past_roles": [...],
  "education": [...],
  "skills": [...],
  "notable_public_projects": [...],
  "public_profiles": [...],
  "disclaimer": "..."
}
```

---

## ❌ Error Response

```json
{
  "error": "INSUFFICIENT_PUBLIC_DATA",
  "message": "Could not build a reliable persona..."
}
```

---

## 🔧 Prerequisites

- `PERPLEXITY_API_KEY` in `.env`
- Server running (for API test)
- Auth token (for API test)

---

**Full Guide:** See `PERPLEXITY_TESTING_GUIDE.md`

