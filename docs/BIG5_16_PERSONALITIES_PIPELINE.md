# Big 5 to 16 Personalities Pipeline

## Overview

This document describes the end-to-end pipeline for analyzing leads using Big 5 (OCEAN) personality traits and mapping them to 16 personality types, then generating personas.

## Architecture

### Components

1. **Personality Analyzer** (`backend/app/ai/personality_analyzer.py`)
   - Uses LLM APIs (OpenAI or Gemini) to analyze lead data
   - Extracts Big 5 trait scores (0-100 scale)
   - Returns structured personality analysis

2. **Personality Mapper** (`backend/app/utils/personality_mapper.py`)
   - Maps Big 5 scores to 16 personality types
   - Uses threshold-based deterministic mapping
   - Supports 5 dimensions: E/I, S/N, T/F, J/P, A/T

3. **Persona Generator** (`backend/app/ai/persona_generator.py`)
   - Generates persona attributes (background, tone, objections, system prompt)
   - Uses LLM to create detailed, realistic personas

4. **Persona Generator Service** (`backend/app/features/personas/persona_generator_service.py`)
   - Orchestrates the full pipeline
   - Coordinates analyzer, mapper, and generator
   - Creates personas in database

## Pipeline Flow

```
Lead Data + Scouting Report
    ↓
Personality Analyzer (LLM)
    ↓
Big 5 Scores (0-100 each)
    ↓
Personality Mapper (Deterministic)
    ↓
16 Personality Type (e.g., "ENTJ-A")
    ↓
Persona Generator (LLM)
    ↓
Persona Attributes (background, tone, objections, system_prompt)
    ↓
Persona Created in Database
```

## API Endpoint

### Generate Persona from Lead

**POST** `/api/personas/from-lead/{lead_id}`

**Query Parameters:**
- `use_scouting_report` (bool, default: true): Use scouting report data if available
- `llm_provider` (string, default: "openai"): LLM provider - "openai" or "gemini"

**Response:** `PersonaResponse` with:
- `personality_type_16`: 16 personality type code (e.g., "ENTJ-A", "INFP-T")
- `persona_cluster`: Persona cluster (Strategist, Explorer, Supporter, Doer)
- `big5_traits`: Big 5 trait scores
- `source_lead_id`: ID of the lead this persona was generated from
- Standard persona fields (name, industry, background, system_prompt, etc.)

### List Personas with Cluster Filter

**GET** `/api/personas/`

**Query Parameters:**
- `persona_cluster` (optional): Filter by cluster (any string value, e.g., Strategist, Explorer, Supporter, Doer, or custom clusters)
- `disc_type` (optional): Filter by DISC type (legacy)
- `industry` (optional): Filter by industry
- `active_only` (bool, default: true): Only return active personas

**Example:**

```bash
curl -X POST "http://localhost:8000/api/personas/from-lead/{lead_id}?use_scouting_report=true&llm_provider=openai" \
  -H "Authorization: Bearer {token}"
```

## 16 Personality Types

The system uses the 16personalities.com model with 5 dimensions:

1. **E/I**: Extraversion vs Introversion
2. **S/N**: Sensing vs Intuition
3. **T/F**: Thinking vs Feeling
4. **J/P**: Judging vs Perceiving
5. **A/T**: Assertive vs Turbulent

### Mapping Rules

- **Extraversion (E/I)**: Based on `extraversion` score (≥50 → E, <50 → I)
- **Sensing/Intuition (S/N)**: Based on `openness` score (≥50 → N, <50 → S)
- **Thinking/Feeling (T/F)**: Based on `agreeableness` score (≥50 → F, <50 → T)
- **Judging/Perceiving (J/P)**: Based on `conscientiousness` score (≥50 → J, <50 → P)
- **Assertive/Turbulent (A/T)**: Based on `neuroticism` score (≥50 → T, <50 → A)

## Persona Clusters

Personas are grouped into 4 clusters for easier management and messaging:

1. **Strategist** (INTJ, ENTJ)
   - Low Agreeableness, High Conscientiousness
   - Logic-driven, results-focused, authority-oriented
   - Messaging: Logic, ROI, data-driven decisions

2. **Explorer** (ENFP, INFP, ENTP, INTP)
   - High Openness, Low Conscientiousness
   - Creative, vision-focused, flexible
   - Messaging: Vision, innovation, new possibilities

3. **Supporter** (ISFJ, ESFJ, ENFJ, INFJ)
   - High Agreeableness
   - Trust-building, community-oriented, values-driven
   - Messaging: Trust, relationships, harmony

4. **Doer** (ESTP, ISTP, ESFP, ISFP)
   - Low Conscientiousness, action-oriented
   - Action-oriented, results-focused, practical
   - Messaging: Speed, immediate outcomes, ease

### Type Examples

- **ENTJ-A**: Commander (Assertive)
- **INFP-T**: Mediator (Turbulent)
- **ESTP-A**: Entrepreneur (Assertive)
- **ISFJ-T**: Defender (Turbulent)

## Big 5 Traits

The system analyzes five personality dimensions:

1. **Openness (O)**: Creativity, curiosity, willingness to try new things (0-100)
2. **Conscientiousness (C)**: Organization, discipline, dependability (0-100)
3. **Extraversion (E)**: Sociability, assertiveness, emotional expressiveness (0-100)
4. **Agreeableness (A)**: Trust, altruism, kindness, cooperation (0-100)
5. **Neuroticism (N)**: Emotional instability, anxiety, moodiness (0-100, inverse of stability)

## Database Schema

### Personas Table

New columns added:
- `personality_type_16` (String, nullable): 16 personality type code (e.g., "ENTJ-A", "INFP-T")
- `persona_cluster` (String, nullable): Persona cluster (Strategist, Explorer, Supporter, Doer)
- `big5_traits` (JSONB, nullable): Big 5 trait scores `{openness, conscientiousness, extraversion, agreeableness, neuroticism}`
- `source_lead_id` (UUID, nullable): ID of lead this persona was generated from

## Usage

### Backend

```python
from app.features.personas.persona_generator_service import PersonaGeneratorService
from uuid import UUID

service = PersonaGeneratorService(llm_provider="openai")
persona = await service.generate_persona_from_lead(
    lead_id=UUID("..."),
    user_id=UUID("..."),
    use_scouting_report=True,
)
```

### Frontend

```typescript
import { generatePersonaFromLead } from '@/features/personas/api'

const persona = await generatePersonaFromLead(leadId, {
  token: authToken,
  useScoutingReport: true,
  llmProvider: 'openai'
})
```

## Configuration

### Environment Variables

- `OPENAI_API_KEY`: Required for OpenAI provider
- `GEMINI_API_KEY`: Required for Gemini provider

### LLM Provider Selection

Choose based on:
- **OpenAI**: Faster, more consistent, better JSON responses
- **Gemini**: Alternative option, potentially lower cost

## Testing

1. Create a lead with scouting report data
2. Call the persona generation endpoint
3. Verify persona is created with:
   - Valid 16 personality type code
   - Big 5 trait scores (all 0-100)
   - Generated system prompt and attributes
   - Source lead ID reference

## Voice Modulation Based on Personality Types

The system automatically generates voice modulation instructions based on the persona's 16 personality type. These instructions guide the AI voice to speak in a manner consistent with the persona's personality during training sessions.

### Voice Modulation Dimensions

The voice modulation system uses all 5 personality dimensions to create detailed speaking instructions:

1. **E/I (Extraversion/Introversion)**
   - **Extraverted (E)**: Higher energy, faster pace, more animated, expressive intonation
   - **Introverted (I)**: Measured pace, thoughtful pauses, moderate volume, subtle intonation

2. **N/S (Intuition/Sensing)**
   - **Intuitive (N)**: Abstract concepts, future-focused language, varied vocabulary
   - **Sensing (S)**: Concrete details, present-focused, straightforward practical language

3. **T/F (Thinking/Feeling)**
   - **Thinking (T)**: Logical, analytical tone, data-driven, objective
   - **Feeling (F)**: Warm, empathetic tone, relationship-focused, emotional expression

4. **J/P (Judging/Perceiving)**
   - **Judging (J)**: Structured, organized speech, clear conclusions, decisive
   - **Perceiving (P)**: Flexible, exploratory speech, open-ended, spontaneous

5. **A/T (Assertive/Turbulent)**
   - **Assertive (A)**: Confident, steady, direct, minimal hesitation, self-assured
   - **Turbulent (T)**: Occasional uncertainty, self-questioning, more "um/uh", subtle confidence variations

### Implementation

Voice modulation instructions are automatically generated by:
- `get_voice_modulation_instructions()` in `backend/app/utils/personality_mapper.py`
- Integrated into system prompts via `PersonaPromptGenerator.generate_prompt()`
- Applied during voice training sessions through the OpenAI Realtime API

### Example

For an **ENTJ-A** (Commander - Assertive) persona:
- Speaks with higher energy and enthusiasm
- Uses faster, animated pace
- Maintains confident, steady voice
- Uses logical, decisive language
- Minimal hesitation patterns

For an **INFP-T** (Mediator - Turbulent) persona:
- Speaks with measured, thoughtful pace
- Takes brief pauses before complex responses
- Uses warm, empathetic tone
- Shows occasional uncertainty ("I think", "maybe")
- More exploratory, open-ended speech patterns

## Implemented Features

- ✅ Personality type filtering in persona list (see `docs/PERSONALITY_TYPE_FILTERING_AND_CHARTS.md`)
- ✅ Visual personality type charts (Bar chart and Pie chart)
- ✅ Persona cluster filtering and display
- ✅ Voice modulation based on 16 personality types

## Future Enhancements

- Batch persona generation
- Personality-based persona recommendations
- A/B testing of persona generation prompts

