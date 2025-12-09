# End-to-End Testing Guide: Perplexity Integration

This guide provides a complete walkthrough for testing the Perplexity web scraping integration for persona research.

## Table of Contents
1. [Prerequisites](#prerequisites)
2. [Setup](#setup)
3. [Testing Methods](#testing-methods)
4. [Step-by-Step Flow](#step-by-step-flow)
5. [Expected Results](#expected-results)
6. [Troubleshooting](#troubleshooting)

---

## Prerequisites

Before testing, ensure you have:

- ✅ Python 3.9+ installed
- ✅ Virtual environment activated (if using one)
- ✅ All dependencies installed (`pip install -r requirements.txt`)
- ✅ Perplexity API key from [Perplexity AI](https://www.perplexity.ai/)
- ✅ Supabase credentials configured (for API endpoint testing)
- ✅ FastAPI server can start without errors

---

## Setup

### Step 1: Configure Environment Variables

Create or update your `.env` file in the `backend/` directory:

```bash
# Required for Perplexity integration
PERPLEXITY_API_KEY=your_perplexity_api_key_here

# Required for API endpoint testing
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# Optional: For API endpoint testing
TEST_EMAIL=test@example.com
TEST_PASSWORD=testpassword123
```

### Step 2: Verify Configuration

Check that your API key is loaded:

```bash
cd backend
python -c "from app.config import settings; print('API Key configured:', bool(settings.PERPLEXITY_API_KEY))"
```

Expected output: `API Key configured: True`

---

## Testing Methods

There are three ways to test the Perplexity integration:

### Method 1: Direct Provider Test (Fastest)
- Tests the `PerplexityProvider` class directly
- No server or authentication needed
- Best for quick validation

### Method 2: API Endpoint Test (Complete Integration)
- Tests the full `/api/personas/research` endpoint
- Requires running server and authentication
- Best for end-to-end validation

### Method 3: Manual API Testing
- Using curl, Postman, or browser
- Tests real-world usage scenarios
- Best for integration testing

---

## Step-by-Step Flow

### Method 1: Direct Provider Test

#### Step 1: Create Test Script

Create a file `test_direct.py`:

```python
import asyncio
import os
import sys
from dotenv import load_dotenv

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
load_dotenv()

from app.ai.perplexity_provider import PerplexityProvider
from app.config import settings

async def test():
    # Check API key
    if not settings.PERPLEXITY_API_KEY:
        print("❌ PERPLEXITY_API_KEY not found")
        return
    
    print("✅ API Key configured")
    
    # Initialize provider
    provider = PerplexityProvider()
    print("✅ Provider initialized")
    
    # Test research
    name = "Sai Mukesh Reddy Vancha"
    print(f"🔍 Researching: {name}")
    
    try:
        # Call Perplexity API
        response = await provider.research_person(name)
        print("✅ API call successful")
        
        # Extract JSON
        persona_data = provider.extract_persona_json(response)
        
        if persona_data:
            print("✅ JSON extracted")
            if "error" in persona_data:
                print(f"⚠️  Error: {persona_data.get('error')}")
                print(f"   Message: {persona_data.get('message')}")
            else:
                print(f"✅ Success!")
                print(f"   Name: {persona_data.get('full_name')}")
                print(f"   Headline: {persona_data.get('headline_or_title')}")
                print(f"   Roles: {len(persona_data.get('current_roles', []))} current")
        else:
            print("❌ Failed to extract JSON")
            print("Raw response:", response.get('choices', [{}])[0].get('message', {}).get('content', '')[:200])
    except Exception as e:
        print(f"❌ Error: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(test())
```

#### Step 2: Run the Test

```bash
cd backend
python test_direct.py
```

#### Step 3: Verify Results

Expected output flow:
```
✅ API Key configured
✅ Provider initialized
🔍 Researching: Sai Mukesh Reddy Vancha
📡 Calling Perplexity API...
✅ API call successful
📝 Extracting JSON...
✅ JSON extracted
✅ Success!
   Name: Sai Mukesh Reddy Vancha
   Headline: Full Stack Developer
   Roles: 2 current
```

---

### Method 2: API Endpoint Test

#### Step 1: Start the Server

```bash
cd backend
uvicorn main:app --reload
```

Expected output:
```
INFO:     Uvicorn running on http://127.0.0.1:8000
INFO:     Application startup complete.
```

#### Step 2: Authenticate (Get Token)

**Option A: Using curl**

```bash
# Sign up (first time) or sign in
curl -X POST http://localhost:8000/api/auth/signin \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "yourpassword"
  }'
```

**Option B: Using Python**

```python
import requests

response = requests.post(
    "http://localhost:8000/api/auth/signin",
    json={"email": "test@example.com", "password": "yourpassword"}
)

token = response.json()["access_token"]
print(f"Token: {token}")
```

Save the `access_token` from the response.

#### Step 3: Call Research Endpoint

**Using curl:**

```bash
curl -X POST http://localhost:8000/api/personas/research \
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Sai Mukesh Reddy Vancha"
  }'
```

**Using Python:**

```python
import requests

token = "YOUR_TOKEN_HERE"  # From Step 2

response = requests.post(
    "http://localhost:8000/api/personas/research",
    headers={
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json"
    },
    json={"name": "Sai Mukesh Reddy Vancha"},
    timeout=90  # Perplexity can be slow
)

print(response.status_code)
print(response.json())
```

#### Step 4: Verify Response

Check the response structure matches expected format.

---

### Method 3: Manual Testing with Browser/Postman

#### Step 1: Start Server

```bash
cd backend
uvicorn main:app --reload
```

#### Step 2: Get Auth Token

1. Open Postman or browser
2. POST to `http://localhost:8000/api/auth/signin`
3. Body (JSON):
   ```json
   {
     "email": "test@example.com",
     "password": "yourpassword"
   }
   ```
4. Copy the `access_token` from response

#### Step 3: Call Research Endpoint

1. POST to `http://localhost:8000/api/personas/research`
2. Headers:
   - `Authorization: Bearer YOUR_TOKEN`
   - `Content-Type: application/json`
3. Body (JSON):
   ```json
   {
     "name": "Sai Mukesh Reddy Vancha"
   }
   ```

#### Step 4: Review Response

Check the JSON response structure.

---

## Expected Results

### Success Response Structure

```json
{
  "full_name": "Sai Mukesh Reddy Vancha",
  "headline_or_title": "Full Stack Developer and MS CS Student",
  "current_roles": [
    "Software Engineer at Company X",
    "Graduate Student at University Y"
  ],
  "past_roles": [
    "Intern at Company Z"
  ],
  "education": [
    "MS Computer Science - University Y",
    "BS Computer Science - University X"
  ],
  "skills": [
    "Python",
    "JavaScript",
    "React",
    "Node.js",
    "FastAPI"
  ],
  "notable_public_projects": [
    "Project Name 1",
    "Project Name 2"
  ],
  "public_profiles": [
    {
      "type": "LinkedIn",
      "url": "https://linkedin.com/in/..."
    },
    {
      "type": "GitHub",
      "url": "https://github.com/..."
    }
  ],
  "disclaimer": "Information gathered from publicly available web sources..."
}
```

### Error Response (Insufficient Data)

```json
{
  "error": "INSUFFICIENT_PUBLIC_DATA",
  "message": "Could not build a reliable persona for this name from public web sources."
}
```

### Error Response (Other Errors)

```json
{
  "error": "API_ERROR",
  "message": "Perplexity API error: 401 - Unauthorized"
}
```

---

## Complete Testing Flow Diagram

```
┌─────────────────────────────────────────────────────────┐
│ 1. Setup                                                 │
│    - Add PERPLEXITY_API_KEY to .env                     │
│    - Verify configuration                                │
└─────────────────┬───────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────┐
│ 2. Choose Testing Method                                 │
│    ├─ Method 1: Direct Provider (Fast)                 │
│    ├─ Method 2: API Endpoint (Complete)                 │
│    └─ Method 3: Manual (Postman/Browser)                │
└─────────────────┬───────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────┐
│ 3. Execute Test                                          │
│    ├─ Initialize PerplexityProvider                     │
│    ├─ Call research_person(name)                        │
│    ├─ Extract JSON from response                        │
│    └─ Validate response structure                        │
└─────────────────┬───────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────┐
│ 4. Verify Results                                        │
│    ├─ Check response status (200 OK)                    │
│    ├─ Validate JSON structure                           │
│    ├─ Check data completeness                           │
│    └─ Verify error handling                             │
└─────────────────────────────────────────────────────────┘
```

---

## Testing Checklist

Use this checklist to ensure comprehensive testing:

### Basic Functionality
- [ ] API key is configured correctly
- [ ] Provider initializes without errors
- [ ] API call completes successfully
- [ ] Response is received (even if empty)
- [ ] JSON is extracted correctly

### Response Validation
- [ ] Success response has all required fields
- [ ] Error responses have proper error structure
- [ ] Empty/null values are handled gracefully
- [ ] Arrays (roles, skills, etc.) are properly formatted

### Error Handling
- [ ] Invalid API key returns appropriate error
- [ ] Network errors are caught and reported
- [ ] Timeout errors are handled (90s timeout)
- [ ] Invalid JSON responses are handled
- [ ] Missing data returns INSUFFICIENT_PUBLIC_DATA

### Integration Testing
- [ ] Endpoint requires authentication
- [ ] Valid token allows access
- [ ] Invalid token is rejected
- [ ] Request validation works (name required)
- [ ] Response format matches DTO schema

### Edge Cases
- [ ] Very common names (may return multiple results)
- [ ] Very obscure names (may return insufficient data)
- [ ] Names with special characters
- [ ] Empty name (should fail validation)
- [ ] Very long names

---

## Troubleshooting

### Issue: "PERPLEXITY_API_KEY not found"

**Solution:**
```bash
# Check .env file exists
ls -la backend/.env

# Verify key is set
grep PERPLEXITY_API_KEY backend/.env

# If missing, add it:
echo "PERPLEXITY_API_KEY=your_key" >> backend/.env
```

### Issue: "Authentication failed"

**Solution:**
1. Ensure server is running: `uvicorn main:app --reload`
2. Check Supabase credentials in `.env`
3. Verify user exists or sign up first
4. Check token is valid (not expired)

### Issue: "Request timed out"

**Solution:**
- Perplexity API can take 30-60 seconds
- Timeout is set to 90 seconds
- Check internet connection
- Try again (may be temporary API issue)

### Issue: "Failed to parse JSON"

**Solution:**
1. Check raw response content
2. Perplexity may return text before/after JSON
3. The extractor handles code blocks and plain JSON
4. If still failing, check the raw response format

### Issue: "API_ERROR: 401 Unauthorized"

**Solution:**
1. Verify API key is correct
2. Check key has proper permissions
3. Ensure key is active (not expired/revoked)
4. Try regenerating key from Perplexity dashboard

### Issue: "Server won't start - proxy error"

**Solution:**
- This is the httpx compatibility issue
- Ensure `main.py` imports `httpx_compat` at the top
- Check `httpx_compat.py` exists and is correct
- Restart server after fixing

---

## Quick Reference Commands

### Start Server
```bash
cd backend
uvicorn main:app --reload
```

### Test Direct Provider
```python
python -c "
import asyncio
from app.ai.perplexity_provider import PerplexityProvider
provider = PerplexityProvider()
result = asyncio.run(provider.research_person('Test Name'))
print(result)
"
```

### Test API Endpoint (curl)
```bash
# Get token
TOKEN=$(curl -s -X POST http://localhost:8000/api/auth/signin \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"pass"}' \
  | jq -r '.access_token')

# Call research
curl -X POST http://localhost:8000/api/personas/research \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Test Name"}'
```

---

## Next Steps After Testing

Once testing is complete:

1. **Verify Data Quality**: Check that returned data is accurate and useful
2. **Performance Testing**: Test with multiple concurrent requests
3. **Error Scenarios**: Test various error conditions
4. **Frontend Integration**: Connect frontend to the endpoint
5. **Monitoring**: Set up logging/monitoring for production use

---

## Support

If you encounter issues not covered in this guide:

1. Check the error message carefully
2. Review the raw API response
3. Verify all configuration is correct
4. Check Perplexity API status/dashboard
5. Review server logs for detailed error information

