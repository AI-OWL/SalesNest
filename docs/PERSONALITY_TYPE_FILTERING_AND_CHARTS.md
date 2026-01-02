# Personality Type Filtering and Visual Charts

## Overview

The system now supports filtering personas by 16 personality type and visualizing personality type distributions with charts.

## Features

### 1. Personality Type Filtering

**API Endpoint:**
```
GET /api/personas/?personality_type_16={type}
```

**Query Parameters:**
- `personality_type_16` (optional): Filter by 16 personality type (e.g., "ENTJ-A", "INFP-T")

**Example:**
```bash
# Get all ENTJ-A personas
GET /api/personas/?personality_type_16=ENTJ-A

# Combine with other filters
GET /api/personas/?personality_type_16=INFP-T&active_only=true
```

**Frontend Usage:**
```typescript
import { getPersonas } from '@/features/personas/api'

const personas = await getPersonas({
  token: authToken,
  personality_type_16: 'ENTJ-A'
})
```

**Component:**
```tsx
import { PersonalityTypeFilter } from '@/features/personas/components/PersonalityTypeFilter'

<PersonalityTypeFilter
  personas={personas}
  selectedType={selectedType}
  onTypeChange={(type) => setSelectedType(type)}
/>
```

### 2. Visual Personality Type Charts

**Component:**
```tsx
import { PersonalityTypeChart } from '@/features/personas/components/PersonalityTypeChart'

<PersonalityTypeChart personas={personas} />
```

**Features:**
- **Bar Chart**: Shows count of personas for each of the 16 personality types
- **Pie Chart**: Shows distribution by personality category (Analyst, Diplomat, Sentinel, Explorer)
- **Summary Stats**: Card-based summary of counts per category

**Chart Data:**
- Groups by base type (e.g., "ENTJ-A" and "ENTJ-T" both counted as "ENTJ")
- Color-coded by personality category
- Sortable and responsive

## Personality Categories

The charts group personality types into 4 categories:

1. **Analyst** (NT)
   - INTJ, INTP, ENTJ, ENTP
   - Color: Indigo/Purple

2. **Diplomat** (NF)
   - INFJ, INFP, ENFJ, ENFP
   - Color: Green/Teal

3. **Sentinel** (SJ)
   - ISTJ, ISFJ, ESTJ, ESFJ
   - Color: Amber/Orange/Red

4. **Explorer** (SP)
   - ISTP, ISFP, ESTP, ESFP
   - Color: Slate/Purple/Amber

## Implementation Details

### Backend

**Route:** `backend/app/features/personas/routes.py`
- Added `personality_type_16` query parameter
- Passes filter to engine

**Engine:** `backend/app/features/personas/engine.py`
- Added `personality_type_16` parameter to `list_personas()`
- Routes to data layer filter method

**Data Layer:** `backend/app/features/personas/data.py`
- Added `get_personas_by_personality_type()` method
- Filters by exact match on `personality_type_16` column

### Frontend

**API Client:** `frontend/src/features/personas/api/index.ts`
- Added `personality_type_16` parameter to `getPersonas()`

**Components:**
- `PersonalityTypeFilter.tsx`: Dropdown filter with grouped options
- `PersonalityTypeChart.tsx`: Visual charts using Recharts library

## Dependencies

The chart component requires the `recharts` library:

```bash
npm install recharts
```

If not already installed, add it to `package.json`:
```json
{
  "dependencies": {
    "recharts": "^2.8.0"
  }
}
```

## Usage Examples

### Filtering Personas by Type

```tsx
const [selectedType, setSelectedType] = useState<string | undefined>()
const [personas, setPersonas] = useState<Persona[]>([])

useEffect(() => {
  async function fetchPersonas() {
    const data = await getPersonas({
      token: authToken,
      personality_type_16: selectedType
    })
    setPersonas(data)
  }
  fetchPersonas()
}, [selectedType, authToken])
```

### Displaying Charts

```tsx
import { PersonalityTypeChart } from '@/features/personas/components/PersonalityTypeChart'

function PersonasPage() {
  const [personas, setPersonas] = useState<Persona[]>([])
  
  return (
    <div>
      <PersonalityTypeChart personas={personas} />
      {/* Rest of your UI */}
    </div>
  )
}
```

### Combined Filtering

```tsx
const [filters, setFilters] = useState({
  personality_type_16: undefined as string | undefined,
  persona_cluster: undefined as string | undefined,
})

const filteredPersonas = await getPersonas({
  token: authToken,
  personality_type_16: filters.personality_type_16,
  persona_cluster: filters.persona_cluster,
})
```

## Notes

- Filtering is case-sensitive (use uppercase, e.g., "ENTJ-A")
- Charts group by base type (ignoring -A/-T modifier)
- Filter component shows only types that exist in the current persona list
- Charts automatically handle missing personality data

