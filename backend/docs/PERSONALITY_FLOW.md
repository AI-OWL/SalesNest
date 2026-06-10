# Personality Profiling System - Step-by-Step Flow

This document describes the complete flow of how leads are enriched with personality profiles, from trigger to storage.

---

## 🎯 Overview

The system enriches CRM leads with:
1. **Big Five (OCEAN) personality scores** (0-100 scale)
2. **16 Personalities MBTI classification** (e.g., "ENTJ-A", "INFP-T")

---

## 📋 Two Entry Points

### Entry Point 1: Manual API Trigger
**Endpoint:** `POST /leads/{lead_id}/personality/enrich`

### Entry Point 2: Background Worker (Automatic)
**Worker:** `PersonalityEnrichmentWorker` runs continuously, checking for pending leads

---

## 🔄 Complete Flow (Step-by-Step)

### **STEP 1: Trigger Enrichment**

#### Option A: Manual API Call
```
User → POST /leads/{lead_id}/personality/enrich
     → routes.py:trigger_enrichment()
     → PersonalityEngine.enrich_lead(lead_id)
```

#### Option B: Background Worker
```
Background Worker Loop (every 60s by default)
  → PersonalityEnrichmentWorker._worker_loop()
  → PersonalityData.get_pending_leads_for_enrichment()
  → Filters leads where:
      - enrichment_status = 'pending'
      - (job_title IS NOT NULL AND job_title != '') OR
        (linkedin_url IS NOT NULL AND linkedin_url != '')
  → For each pending lead:
      → PersonalityEngine.enrich_lead(lead_id)
```

**File:** `backend/app/features/personality/engine.py` (lines 181-223)

---

### **STEP 2: Update Status to IN_PROGRESS**

```python
PersonalityEngine.enrich_lead(lead_id)
  → PersonalityData.update_lead_enrichment_status(
      lead_id, 
      EnrichmentStatus.IN_PROGRESS
    )
  → Updates Lead.enrichment_status = 'in_progress' in database
```

**File:** `backend/app/features/personality/engine.py` (line 62)  
**File:** `backend/app/features/personality/data.py` (lines 162-177)

---

### **STEP 3: Fetch Lead Data**

```python
PersonalityEngine.enrich_lead(lead_id)
  → Database query: SELECT * FROM leads WHERE id = lead_id
  → Validates lead exists
  → Checks if lead has job_title OR linkedin_url
    - If neither exists → Set status to FAILED, return False
```

**File:** `backend/app/features/personality/engine.py` (lines 64-80)

---

### **STEP 4: Call Personality Analysis Service**

```python
PersonalityEngine.enrich_lead(lead_id)
  → enrich_lead_personality(
      job_title=lead.job_title,
      company_name=lead.company_name,
      linkedin_url=lead.linkedin_url,
      api_key=settings.OPENAI_API_KEY
    )
```

**File:** `backend/app/features/personality/engine.py` (lines 84-89)  
**File:** `backend/app/services/personality_analysis.py` (lines 360-402)

---

### **STEP 5: LLM Analysis - Get OCEAN Scores**

```python
enrich_lead_personality()
  → analyze_ocean_scores_from_profile(
      job_title, company_name, linkedin_url, api_key
    )
  
  → Builds prompt:
      System: OCEAN_ANALYSIS_PROMPT (psychometrician instructions)
      User: "Professional Profile:
              Job Title: {job_title}
              Company: {company_name}
              LinkedIn: {linkedin_url}
              
              Analyze this profile and return OCEAN scores as JSON."
  
  → OpenAI API Call:
      - Model: gpt-5-mini-2025-08-07
      - Temperature: 0.3 (for consistency)
      - Response Format: JSON
      
  → Parses JSON response:
      {
        "openness": 0.75,
        "conscientiousness": 0.80,
        "extraversion": 0.90,
        "agreeableness": 0.40,
        "neuroticism": 0.30
      }
  
  → Validates and returns OceanScores object (0.0-1.0 scale)
```

**File:** `backend/app/services/personality_analysis.py` (lines 287-352)

---

### **STEP 6: Convert OCEAN to 16 Personalities**

```python
enrich_lead_personality()
  → calculate_16_personalities(ocean_scores.model_dump())
  
  → Algorithm (threshold = 0.5):
      
      # Dimension 1: E vs I
      if extraversion > 0.5:
          dimension_ei = "E"  # Extraverted
      else:
          dimension_ei = "I"  # Introverted
      
      # Dimension 2: N vs S
      if openness > 0.5:
          dimension_ns = "N"  # Intuitive
      else:
          dimension_ns = "S"  # Sensing
      
      # Dimension 3: F vs T
      if agreeableness > 0.5:
          dimension_ft = "F"  # Feeling
      else:
          dimension_ft = "T"  # Thinking
      
      # Dimension 4: J vs P
      if conscientiousness > 0.5:
          dimension_jp = "J"  # Judging
      else:
          dimension_jp = "P"  # Perceiving
      
      # Build base MBTI code (4 letters)
      mbti_base = f"{dimension_ei}{dimension_ns}{dimension_ft}{dimension_jp}"
      # Example: "ENTJ"
      
      # Identity: A vs T
      if neuroticism > 0.5:
          identity = "T"  # Turbulent
      else:
          identity = "A"  # Assertive
      
      mbti_code = f"{mbti_base}-{identity}"
      # Example: "ENTJ-A"
  
  → Lookup in PERSONALITY_MAPPING:
      - Gets persona_name (e.g., "Commander")
      - Gets category (e.g., "Analyst")
      - Gets short_description
      - Gets sales_strategy
  
  → Calculate confidence:
      - Distance from threshold for each dimension
      - Average distance * 2.0 (scaled to 0-1)
  
  → Returns PersonalityClassification object
```

**File:** `backend/app/services/personality_analysis.py` (lines 168-248)

**Example:**
```
Input OCEAN scores:
  openness: 0.7          → N (Intuitive)
  conscientiousness: 0.8  → J (Judging)
  extraversion: 0.9      → E (Extraverted)
  agreeableness: 0.4     → T (Thinking)
  neuroticism: 0.3       → A (Assertive)

Result: ENTJ-A → "Commander" (Analyst category)
```

---

### **STEP 7: Convert Scores to 0-100 Scale**

```python
PersonalityEngine.enrich_lead(lead_id)
  → Converts OceanScores (0.0-1.0) to BigFiveScores (0-100):
      big_five_scores = BigFiveScores(
          openness=ocean_scores.openness * 100,
          conscientiousness=ocean_scores.conscientiousness * 100,
          extraversion=ocean_scores.extraversion * 100,
          agreeableness=ocean_scores.agreeableness * 100,
          neuroticism=ocean_scores.neuroticism * 100,
      )
```

**File:** `backend/app/features/personality/engine.py` (lines 94-101)

---

### **STEP 8: Get or Create Personality Profile**

```python
PersonalityEngine.enrich_lead(lead_id)
  → PersonalityData.get_or_create_profile(lead_id)
  
  → Database query:
      SELECT * FROM personality_profiles WHERE lead_id = lead_id
  
  → If profile doesn't exist:
      INSERT INTO personality_profiles (lead_id, enrichment_status)
      VALUES (lead_id, 'pending')
  
  → Returns PersonalityProfile model
```

**File:** `backend/app/features/personality/engine.py` (line 104)  
**File:** `backend/app/features/personality/data.py` (lines 179-196)

---

### **STEP 9: Update Profile with Results**

```python
PersonalityEngine.enrich_lead(lead_id)
  → PersonalityData.update_profile(lead_id, update_data)
  
  → update_data = PersonalityProfileUpdate(
      big_five=big_five_scores,  # 0-100 scale
      personality_type=classification.mbti_code,  # e.g., "ENTJ-A"
      personality_type_name=classification.persona_name,  # e.g., "Commander"
      personality_type_description=classification.short_description,
      big_five_confidence=classification.confidence,
      personality_type_confidence=classification.confidence,
      enrichment_status=EnrichmentStatus.COMPLETED,
      raw_analysis={
          "ocean_scores": ocean_scores.model_dump(),
          "sales_strategy": classification.sales_strategy,
          "category": classification.category,
      },
  )
  
  → Database UPDATE:
      UPDATE personality_profiles SET
          openness = 75.0,
          conscientiousness = 80.0,
          extraversion = 90.0,
          agreeableness = 40.0,
          neuroticism = 30.0,
          personality_type = 'ENTJ-A',
          personality_type_name = 'Commander',
          personality_type_description = 'Bold, strong-willed, always find a way.',
          big_five_confidence = 0.85,
          personality_type_confidence = 0.85,
          enrichment_status = 'completed',
          raw_analysis = {...},
          updated_at = NOW()
      WHERE lead_id = lead_id
```

**File:** `backend/app/features/personality/engine.py` (lines 107-120)  
**File:** `backend/app/features/personality/data.py` (lines 123-160)

---

### **STEP 10: Update Lead Status to COMPLETED**

```python
PersonalityEngine.enrich_lead(lead_id)
  → PersonalityData.update_lead_enrichment_status(
      lead_id, 
      EnrichmentStatus.COMPLETED
    )
  
  → Database UPDATE:
      UPDATE leads SET enrichment_status = 'completed'
      WHERE id = lead_id
```

**File:** `backend/app/features/personality/engine.py` (line 126)  
**File:** `backend/app/features/personality/data.py` (lines 162-177)

---

### **STEP 11: Return Success**

```python
PersonalityEngine.enrich_lead(lead_id)
  → Returns True (success)
  
  → If manual API call:
      Returns {"message": "Enrichment completed", "profile": profile}
  
  → If background worker:
      Logs success, continues to next lead
```

**File:** `backend/app/features/personality/engine.py` (line 128)

---

## 🗄️ Database Schema

### `leads` table
- `id` (UUID, PK)
- `job_title` (String, nullable)
- `linkedin_url` (String, nullable)
- `company_name` (String, nullable)
- `enrichment_status` (String: 'pending', 'in_progress', 'completed', 'failed')

### `personality_profiles` table
- `id` (UUID, PK)
- `lead_id` (UUID, FK → leads.id, unique)
- `openness` (Float, 0-100)
- `conscientiousness` (Float, 0-100)
- `extraversion` (Float, 0-100)
- `agreeableness` (Float, 0-100)
- `neuroticism` (Float, 0-100)
- `personality_type` (String, e.g., "ENTJ-A")
- `personality_type_name` (String, e.g., "Commander")
- `personality_type_description` (Text)
- `big_five_confidence` (Float, 0.0-1.0)
- `personality_type_confidence` (Float, 0.0-1.0)
- `raw_analysis` (JSONB)
- `enrichment_status` (String)
- `enrichment_error` (Text, nullable)
- `created_at` (DateTime)
- `updated_at` (DateTime)

---

## 🔍 Error Handling

### If Lead Not Found
```
→ Set enrichment_status = 'failed'
→ Set enrichment_error = "Lead not found"
→ Return False
```

### If No job_title or linkedin_url
```
→ Set enrichment_status = 'failed'
→ Set enrichment_error = "No job_title or linkedin_url available"
→ Return False
```

### If LLM Analysis Fails
```
→ Exception caught in enrich_lead()
→ Set enrichment_status = 'failed'
→ Set enrichment_error = str(exception)
→ Log error with stack trace
→ Return False
```

**File:** `backend/app/features/personality/engine.py` (lines 131-136)

---

## 📊 Data Flow Summary

```
Lead (job_title, linkedin_url)
    ↓
[STEP 1-3] Trigger & Validation
    ↓
[STEP 4-5] LLM Analysis → OCEAN Scores (0.0-1.0)
    ↓
[STEP 6] Convert OCEAN → 16 Personalities (MBTI code)
    ↓
[STEP 7] Scale OCEAN to 0-100
    ↓
[STEP 8-9] Store in personality_profiles table
    ↓
[STEP 10] Mark lead.enrichment_status = 'completed'
    ↓
✅ Done
```

---

## 🎯 Key Files Reference

1. **API Routes:** `backend/app/features/personality/routes.py`
2. **Business Logic:** `backend/app/features/personality/engine.py`
3. **Data Layer:** `backend/app/features/personality/data.py`
4. **Analysis Service:** `backend/app/services/personality_analysis.py`
5. **Models:** `backend/app/models/personality_profiles.py`
6. **DTOs:** `backend/app/features/personality/dto.py`

---

## 🔄 Background Worker Details

The `PersonalityEnrichmentWorker` runs continuously:

1. **Start:** `worker.start(check_interval=60)` - checks every 60 seconds
2. **Loop:** `_worker_loop()` runs indefinitely
3. **Query:** Gets up to 10 pending leads per iteration
4. **Process:** Enriches each lead asynchronously
5. **Concurrency:** Limits concurrent enrichments to avoid overwhelming system
6. **Stop:** `worker.stop()` cancels the background task

**File:** `backend/app/features/personality/engine.py` (lines 140-248)



