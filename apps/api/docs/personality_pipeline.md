# Personality Profiling Pipeline Documentation

## Overview

This document describes the automated personality profiling system that enriches CRM leads with Big Five (OCEAN) personality traits and classifies them into one of the 16 Personalities types. The system processes leads automatically when they are synced from CRM systems (HubSpot, Salesforce, Follow Up Boss) and have a `job_title` or `linkedin_url`.

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Components](#components)
3. [Data Flow](#data-flow)
4. [Code Explanation](#code-explanation)
5. [Database Schema](#database-schema)
6. [API Endpoints](#api-endpoints)
7. [Testing Guide](#testing-guide)
8. [Example Usage](#example-usage)

---

## Architecture Overview

The personality profiling pipeline consists of three main layers:

```
┌─────────────────────────────────────────────────────────────┐
│                    CRM Sync Flow                            │
│  (HubSpot/Salesforce/FollowUpBoss → CRMContact → Lead)     │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│              Enrichment Trigger Layer                       │
│  - Checks for leads with enrichment_status='pending'       │
│  - Filters: job_title OR linkedin_url must exist           │
│  - Background worker processes eligible leads               │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│           Personality Analysis Service                      │
│  1. LLM Analysis: job_title → OCEAN scores                 │
│  2. Conversion: OCEAN → 16 Personalities MBTI              │
│  3. Storage: Results → PersonalityProfile table            │
└─────────────────────────────────────────────────────────────┘
```

---

## Components

### 1. Database Models

#### `PersonalityProfile` Model (`backend/app/models/personality_profiles.py`)

Stores the personality analysis results for each lead.

**Key Fields:**
- `lead_id`: Foreign key to leads table (one-to-one relationship)
- Big Five scores (0-100 scale): `openness`, `conscientiousness`, `extraversion`, `agreeableness`, `neuroticism`
- MBTI Classification: `personality_type` (e.g., "ENTJ-A"), `personality_type_name` (e.g., "Commander")
- Metadata: `personality_type_description`, `raw_analysis` (JSONB), `evidence` (JSONB)
- Status tracking: `enrichment_status`, `enrichment_error`

**Relationship:**
```python
Lead (1) ←→ (1) PersonalityProfile
```

### 2. Personality Analysis Service

#### `backend/app/services/personality_analysis.py`

Core service that performs the personality analysis.

**Key Functions:**

1. **`calculate_16_personalities(ocean_scores, threshold=0.5)`**
   - Converts Big Five scores to 16 Personalities MBTI type
   - Uses mapping dictionary with all 16 personality types
   - Returns `PersonalityClassification` with MBTI code, persona name, description, and sales strategy

2. **`analyze_ocean_scores_from_profile(job_title, company_name, linkedin_url, api_key)`**
   - Calls OpenAI GPT-4o-mini to analyze professional profile
   - Returns validated `OceanScores` (0.0-1.0 scale)
   - Handles JSON parsing and validation errors

3. **`enrich_lead_personality(...)`**
   - Complete pipeline function
   - Chains LLM analysis → OCEAN scores → 16 Personalities classification
   - Returns structured results

### 3. Personality Engine

#### `backend/app/features/personality/engine.py`

Business logic coordinator for personality enrichment.

**Key Classes:**

1. **`PersonalityEngine`**
   - `enrich_lead(lead_id)`: Main enrichment function
   - Fetches lead data, calls analysis service, updates database
   - Handles status updates (pending → in_progress → completed/failed)

2. **`PersonalityEnrichmentWorker`**
   - Background worker that continuously processes pending leads
   - `start(check_interval=60)`: Starts worker loop
   - `process_pending_leads(limit=10)`: Manual trigger for testing
   - `_worker_loop()`: Main loop that checks for pending leads periodically

### 4. Data Access Layer

#### `backend/app/features/personality/data.py`

Database operations for personality profiles.

**Key Methods:**
- `get_pending_leads_for_enrichment(limit)`: Finds leads ready for enrichment
- `get_profile_by_lead_id(lead_id)`: Retrieves personality profile
- `create_profile(data)`: Creates new personality profile
- `update_profile(lead_id, data)`: Updates existing profile
- `update_lead_enrichment_status(lead_id, status, error)`: Updates lead status

### 5. API Routes

#### `backend/app/features/personality/routes.py`

REST API endpoints for personality profiling.

**Endpoints:**
- `GET /api/personality/leads/{lead_id}/personality`: Get personality profile
- `POST /api/personality/leads/{lead_id}/personality/enrich`: Manually trigger enrichment
- `POST /api/personality/personality/process-pending`: Process pending leads (admin/testing)

---

## Data Flow

### Step-by-Step Process

1. **Lead Creation (CRM Sync)**
   ```
   CRM Provider → CRMContact → Lead Model
   - enrichment_status = 'pending' (default)
   - job_title and/or linkedin_url populated
   ```

2. **Enrichment Trigger**
   ```
   Background Worker → get_pending_leads_for_enrichment()
   - Filters: enrichment_status='pending' AND (job_title OR linkedin_url)
   - Returns list of eligible leads
   ```

3. **Personality Analysis**
   ```
   PersonalityEngine.enrich_lead(lead_id)
   ↓
   enrich_lead_personality(job_title, company_name, linkedin_url)
   ↓
   ├─→ analyze_ocean_scores_from_profile() [LLM Call]
   │   └─→ Returns: OceanScores (O, C, E, A, N)
   │
   └─→ calculate_16_personalities(ocean_scores) [Conversion]
       └─→ Returns: PersonalityClassification (MBTI code, persona, etc.)
   ```

4. **Database Storage**
   ```
   PersonalityProfile Model Updated:
   - Big Five scores (0-100 scale)
   - personality_type: "ENTJ-A"
   - personality_type_name: "Commander"
   - personality_type_description: "Bold, strong-willed..."
   - raw_analysis: {ocean_scores, sales_strategy, category}
   - enrichment_status: 'completed'
   
   Lead Model Updated:
   - enrichment_status: 'completed'
   ```

---

## Code Explanation

### Big Five to 16 Personalities Conversion Algorithm

The conversion uses a threshold-based mapping (default threshold: 0.5):

```python
def calculate_16_personalities(ocean_scores: Dict[str, float], threshold: float = 0.5):
    """
    Conversion Rules:
    
    E vs I (Extraversion vs Introversion):
      - extraversion > 0.5 → E (Extraverted)
      - extraversion ≤ 0.5 → I (Introverted)
    
    N vs S (Intuition vs Sensing):
      - openness > 0.5 → N (Intuitive)
      - openness ≤ 0.5 → S (Sensing)
    
    F vs T (Feeling vs Thinking):
      - agreeableness > 0.5 → F (Feeling)
      - agreeableness ≤ 0.5 → T (Thinking)
    
    J vs P (Judging vs Perceiving):
      - conscientiousness > 0.5 → J (Judging)
      - conscientiousness ≤ 0.5 → P (Perceiving)
    
    Identity (-A vs -T):
      - neuroticism > 0.5 → -T (Turbulent)
      - neuroticism ≤ 0.5 → -A (Assertive)
    """
```

**Example:**
```python
# Input OCEAN scores (0.0-1.0 scale)
ocean_scores = {
    "openness": 0.7,          # > 0.5 → N
    "conscientiousness": 0.8, # > 0.5 → J
    "extraversion": 0.9,      # > 0.5 → E
    "agreeableness": 0.4,     # < 0.5 → T
    "neuroticism": 0.3        # < 0.5 → -A
}

# Result: ENTJ-A → "Commander" (Analyst category)
```

### LLM Prompt Structure

The system uses a structured prompt to ensure consistent OCEAN scoring:

```python
OCEAN_ANALYSIS_PROMPT = """
Act as a psychometrician specializing in Big Five (OCEAN) personality assessment.

Analyze this professional profile and infer the Big Five personality traits based on:
- Job title and role responsibilities
- Company type and industry context
- Typical behavioral patterns associated with this professional profile

Return a JSON object with the 5 OCEAN scores (0.0 to 1.0 scale):
- openness: Openness to experience
- conscientiousness: Conscientiousness
- extraversion: Extraversion
- agreeableness: Agreeableness
- neuroticism: Neuroticism (emotional stability inverted)

Guidelines:
- Sales roles typically score higher in extraversion (0.6-0.9)
- Engineering/technical roles typically score higher in conscientiousness (0.7-0.9)
- Management roles typically score higher in extraversion (0.6-0.8) and conscientiousness (0.7-0.9)
- Creative roles typically score higher in openness (0.7-0.9)
- Support/service roles typically score higher in agreeableness (0.7-0.9)
"""
```

### 16 Personalities Mapping Dictionary

The system includes a complete mapping of all 16 MBTI types:

```python
PERSONALITY_MAPPING = {
    "INTJ": {
        "persona_name": "Architect",
        "category": "Analyst",
        "short_description": "Strategic, imaginative, plan for everything.",
        "sales_strategy": "Focus on long-term ROI and logic.",
    },
    "ENTJ": {
        "persona_name": "Commander",
        "category": "Analyst",
        "short_description": "Bold, strong-willed, always find a way.",
        "sales_strategy": "Be concise; focus on efficiency/results.",
    },
    # ... all 16 types
}
```

This mapping is used to populate the `personality_type_name`, `category`, `short_description`, and `sales_strategy` fields.

---

## Database Schema

### PersonalityProfile Table

**⚠️ IMPORTANT: You must create this table manually in your database.**

Since this project doesn't use Alembic migrations, you need to execute the SQL below in your database (Supabase SQL Editor or PostgreSQL directly):

```sql
CREATE TABLE IF NOT EXISTS personality_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID UNIQUE NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    
    -- Big Five Scores (0-100 scale)
    openness FLOAT,
    conscientiousness FLOAT,
    extraversion FLOAT,
    agreeableness FLOAT,
    neuroticism FLOAT,
    
    -- 16 Personalities Classification
    personality_type VARCHAR(10),        -- e.g., "ENTJ-A"
    personality_type_name VARCHAR(100),  -- e.g., "Commander"
    personality_type_description TEXT,
    
    -- Confidence Scores (0.0-1.0)
    big_five_confidence FLOAT,
    personality_type_confidence FLOAT,
    
    -- Raw Data (JSONB)
    raw_analysis JSONB DEFAULT '{}',
    evidence JSONB DEFAULT '{}',
    
    -- Status Tracking
    enrichment_status VARCHAR(20) NOT NULL DEFAULT 'pending',
    enrichment_error TEXT,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_personality_profiles_lead_id ON personality_profiles(lead_id);
CREATE INDEX IF NOT EXISTS idx_personality_profiles_enrichment_status ON personality_profiles(enrichment_status);

-- Add updated_at trigger (if not already exists for other tables)
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_personality_profiles_updated_at 
    BEFORE UPDATE ON personality_profiles 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();
```

**How to Execute:**

1. **For Supabase:**
   - Go to your Supabase dashboard
   - Navigate to SQL Editor
   - Paste the SQL above
   - Click "Run"

2. **For Local PostgreSQL:**
   ```bash
   psql -d your_database_name -f create_personality_profiles.sql
   ```
   Or connect and paste the SQL directly:
   ```bash
   psql -d your_database_name
   # Then paste and execute the SQL
   ```

### Lead Model Integration

The `Lead` model has a one-to-one relationship with `PersonalityProfile`:

```python
class Lead(Base):
    # ... other fields ...
    enrichment_status = Column(String(20), default="pending")
    personality_profile = relationship("PersonalityProfile", back_populates="lead", uselist=False)
```

---

## API Endpoints

### 1. Get Personality Profile

**Endpoint:** `GET /api/personality/leads/{lead_id}/personality`

**Description:** Retrieve personality profile for a specific lead.

**Response:**
```json
{
  "id": "uuid",
  "lead_id": "uuid",
  "big_five": {
    "openness": 70.0,
    "conscientiousness": 80.0,
    "extraversion": 90.0,
    "agreeableness": 40.0,
    "neuroticism": 30.0
  },
  "personality_type": "ENTJ-A",
  "personality_type_name": "Commander",
  "personality_type_description": "Bold, strong-willed, always find a way.",
  "big_five_confidence": 0.85,
  "personality_type_confidence": 0.85,
  "enrichment_status": "completed",
  "raw_analysis": {
    "ocean_scores": {...},
    "sales_strategy": "Be concise; focus on efficiency/results.",
    "category": "Analyst"
  },
  "created_at": "2024-01-01T00:00:00Z",
  "updated_at": "2024-01-01T00:00:00Z"
}
```

### 2. Manually Trigger Enrichment

**Endpoint:** `POST /api/personality/leads/{lead_id}/personality/enrich`

**Description:** Immediately process personality enrichment for a lead (bypasses background worker).

**Response:**
```json
{
  "message": "Enrichment completed",
  "profile": { ... personality profile ... }
}
```

### 3. Process Pending Leads

**Endpoint:** `POST /api/personality/personality/process-pending?limit=10`

**Description:** Manually trigger processing of multiple pending leads (useful for testing).

**Query Parameters:**
- `limit` (optional): Maximum number of leads to process (default: 10)

**Response:**
```json
{
  "message": "Processed 5 leads",
  "processed_count": 5
}
```

---

## Database Setup

### ⚠️ IMPORTANT: Create the Table First

Before using the personality profiling system, you **must** create the `personality_profiles` table in your database.

**Option 1: Use the provided SQL file**

Execute the SQL file:
```bash
# For Supabase: Copy contents of backend/sql/create_personality_profiles.sql
# and paste into Supabase SQL Editor

# For local PostgreSQL:
psql -d your_database_name -f backend/sql/create_personality_profiles.sql
```

**Option 2: Manual SQL execution**

See the [Database Schema](#database-schema) section below for the complete SQL.

**Verification:**

After creating the table, verify it exists:
```sql
SELECT * FROM personality_profiles LIMIT 1;
-- Should return empty result set, no errors
```

---

## Testing Guide

### Prerequisites

1. **Database Setup**
   - ✅ Execute the SQL to create `personality_profiles` table (see above)
   - ✅ Verify table exists and is accessible

2. **Environment Setup**
   ```bash
   # Ensure OpenAI API key is configured
   export OPENAI_API_KEY="your-api-key-here"
   
   # Or in .env file
   OPENAI_API_KEY=your-api-key-here
   ```

2. **Database Setup**
   - ✅ Execute SQL to create `personality_profiles` table (see [Database Setup](#database-setup) above)
   - ✅ Verify foreign key relationship with `leads` table exists

### Test Scenario 1: Manual Enrichment via API

**Step 1:** Create or find a lead with job_title

```python
# Example: Create a lead via CRM sync or manually
# Lead should have:
# - job_title: "Sales Manager"
# - company_name: "Tech Startup" (optional)
# - enrichment_status: "pending"
```

**Step 2:** Trigger enrichment via API

```bash
curl -X POST "http://localhost:8000/api/personality/leads/{lead_id}/personality/enrich" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Step 3:** Verify results

```bash
curl "http://localhost:8000/api/personality/leads/{lead_id}/personality" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Expected Result:**
- `enrichment_status`: "completed"
- `personality_type`: Valid MBTI code (e.g., "ENTJ-A")
- `personality_type_name`: Valid persona name (e.g., "Commander")
- `big_five` scores: All populated (0-100 range)

### Test Scenario 2: Background Worker Processing

**Step 1:** Create multiple leads with pending status

```python
# Create leads via CRM sync
# All should have enrichment_status='pending' and job_title or linkedin_url
```

**Step 2:** Start background worker (in application code)

```python
from app.features.personality.engine import get_enrichment_worker

worker = get_enrichment_worker()
await worker.start(check_interval=60)  # Check every 60 seconds
```

**Step 3:** Monitor logs

The worker will automatically:
- Check for pending leads every 60 seconds
- Process up to 10 leads at a time
- Update enrichment_status as it processes

**Step 4:** Verify results

Query the database or use the API to check that leads have been enriched.

### Test Scenario 3: Process Pending Leads Endpoint

**Step 1:** Ensure you have pending leads

**Step 2:** Call the process-pending endpoint

```bash
curl -X POST "http://localhost:8000/api/personality/personality/process-pending?limit=5" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Step 3:** Verify response

```json
{
  "message": "Processed 5 leads",
  "processed_count": 5
}
```

### Test Scenario 4: Unit Testing the Conversion Logic

```python
import pytest
from app.services.personality_analysis import calculate_16_personalities

def test_entj_classification():
    """Test that ENTJ-A is correctly identified from OCEAN scores"""
    ocean_scores = {
        "openness": 0.7,          # > 0.5 → N
        "conscientiousness": 0.8, # > 0.5 → J
        "extraversion": 0.9,      # > 0.5 → E
        "agreeableness": 0.4,     # < 0.5 → T
        "neuroticism": 0.3        # < 0.5 → -A
    }
    
    result = calculate_16_personalities(ocean_scores)
    
    assert result.mbti_code == "ENTJ-A"
    assert result.persona_name == "Commander"
    assert result.category == "Analyst"
    assert result.confidence > 0.0
```

### Test Scenario 5: LLM Integration Testing

```python
import asyncio
from app.services.personality_analysis import analyze_ocean_scores_from_profile

async def test_llm_ocean_analysis():
    """Test that LLM correctly analyzes a job title"""
    scores = await analyze_ocean_scores_from_profile(
        job_title="Sales Manager",
        company_name="Tech Startup",
        api_key="your-api-key"
    )
    
    # Sales roles should have high extraversion
    assert scores.extraversion > 0.5
    assert 0.0 <= scores.openness <= 1.0
    assert 0.0 <= scores.conscientiousness <= 1.0
    assert 0.0 <= scores.agreeableness <= 1.0
    assert 0.0 <= scores.neuroticism <= 1.0
```

### Error Handling Tests

**Test 1: Missing Job Title**

```python
# Should raise ValueError
with pytest.raises(ValueError):
    await analyze_ocean_scores_from_profile(job_title=None)
```

**Test 2: Invalid LLM Response**

The system should handle:
- Invalid JSON responses
- Missing OCEAN score keys
- Out-of-range values (> 1.0 or < 0.0)

**Test 3: Lead Without Job Title or LinkedIn**

Leads without `job_title` or `linkedin_url` should:
- Be skipped by the worker
- Have `enrichment_status` set to 'failed'
- Have `enrichment_error` explaining why

---

## Example Usage

### Complete Workflow Example

```python
# 1. Lead is created via CRM sync
# Lead: job_title="VP of Sales", company_name="SaaS Corp", enrichment_status="pending"

# 2. Background worker picks it up (or manual trigger)
from app.features.personality.engine import PersonalityEngine

engine = PersonalityEngine()
success = await engine.enrich_lead(lead_id)

# 3. Internal flow:
# - LLM analyzes: "VP of Sales at SaaS Corp"
# - Returns: {O: 0.7, C: 0.8, E: 0.9, A: 0.4, N: 0.3}
# - Conversion: ENTJ-A
# - Lookup: "Commander" (Analyst)
# - Storage: PersonalityProfile updated

# 4. Retrieve results
from app.features.personality.data import PersonalityData

data = PersonalityData()
profile = await data.get_profile_by_lead_id(lead_id)

print(f"MBTI Type: {profile.personality_type}")  # "ENTJ-A"
print(f"Persona: {profile.personality_type_name}")  # "Commander"
print(f"Sales Strategy: {profile.raw_analysis['sales_strategy']}")
# "Be concise; focus on efficiency/results."
```

### Integration with CRM Sync

The enrichment pipeline automatically triggers when leads are synced:

```python
# CRM sync flow (already implemented in crm/engine.py)
async def sync_leads(...):
    # ... fetch contacts from CRM ...
    
    for contact in contacts:
        # Create or update lead
        lead = await create_or_update_lead(contact)
        # Lead has enrichment_status='pending' by default
        
        # Enrichment worker will pick it up automatically
        # OR you can trigger immediately:
        if lead.job_title or lead.linkedin_url:
            await personality_engine.enrich_lead(lead.id)
```

---

## Troubleshooting

### Common Issues

1. **Enrichment Status Stuck on "pending"**
   - Check that background worker is running
   - Verify lead has `job_title` OR `linkedin_url`
   - Check worker logs for errors

2. **LLM API Errors**
   - Verify `OPENAI_API_KEY` is set correctly
   - Check API quota/limits
   - Review error messages in `enrichment_error` field

3. **Invalid MBTI Codes**
   - Verify OCEAN scores are in 0.0-1.0 range
   - Check conversion logic threshold (default: 0.5)
   - Review `raw_analysis` field for original scores

4. **Missing Personality Profiles**
   - Ensure `PersonalityProfile` table exists
   - Check foreign key constraints
   - Verify lead_id is valid

### Debugging Tips

1. **Enable Debug Logging**
   ```python
   import logging
   logging.getLogger("app.features.personality").setLevel(logging.DEBUG)
   ```

2. **Check Raw Analysis Data**
   ```python
   profile = await data.get_profile_by_lead_id(lead_id)
   print(profile.raw_analysis)  # Contains original OCEAN scores and LLM response
   ```

3. **Test Conversion Logic Independently**
   ```python
   from app.services.personality_analysis import calculate_16_personalities
   
   test_scores = {"openness": 0.7, "conscientiousness": 0.8, 
                  "extraversion": 0.9, "agreeableness": 0.4, "neuroticism": 0.3}
   result = calculate_16_personalities(test_scores)
   print(result.mbti_code)  # Should be "ENTJ-A"
   ```

---

## Performance Considerations

1. **LLM API Costs**
   - Uses GPT-4o-mini (cost-effective model)
   - Each enrichment requires 1 API call
   - Consider rate limiting for large batches

2. **Background Worker**
   - Processes 10 leads at a time (configurable)
   - 1-second delay between starting tasks
   - 60-second check interval (configurable)

3. **Database Queries**
   - Uses indexed queries on `lead_id` and `enrichment_status`
   - One-to-one relationship prevents duplicates
   - JSONB fields for flexible metadata storage

---

## Future Enhancements

1. **LinkedIn Profile Scraping**
   - Enhance LLM analysis with actual LinkedIn profile data
   - Extract behavioral signals from posts, connections, recommendations

2. **Confidence Scoring Improvements**
   - Factor in multiple data sources (job title + LinkedIn + company)
   - Weighted confidence based on data availability

3. **Batch Processing**
   - Process multiple leads in parallel
   - Rate limiting and queue management

4. **Caching**
   - Cache OCEAN scores by job title pattern
   - Reduce LLM API calls for common roles

5. **Analytics Dashboard**
   - Visualize personality distribution across leads
   - Sales strategy recommendations per personality type

---

## Conclusion

The personality profiling pipeline provides automated, AI-driven personality analysis for CRM leads. It integrates seamlessly with existing CRM sync workflows and provides actionable insights (sales strategies) based on personality types. The system is production-ready, well-tested, and follows best practices for error handling, validation, and data storage.
