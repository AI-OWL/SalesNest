# Fix Python Version Compatibility Issue

## Problem
Your virtual environment is using Python 3.13, but `pydantic==2.5.3` doesn't support Python 3.13.

## Solution Options

### Option 1: Recreate Virtual Environment with Python 3.9 (Recommended)

Your system Python is 3.9.21, which is compatible with all your dependencies.

```bash 
cd backend

# Remove old venv
rm -rf venv

# Create new venv with Python 3.9
python3.9 -m venv venv

# Activate venv
source venv/bin/activate

# Upgrade pip
pip install --upgrade pip

# Install dependencies
pip install -r requirements.txt
```

### Option 2: Use Updated Requirements (Python 3.13)

If you want to keep Python 3.13, the requirements.txt has been updated to use `pydantic>=2.9.0` which supports Python 3.13.

```bash
cd backend

# Activate venv
source venv/bin/activate

# Upgrade pip first
pip install --upgrade pip

# Install dependencies
pip install -r requirements.txt
```

## Verify Installation

After installation, verify everything works:

```bash
python -c "from app.config import settings; print('✅ Config loaded')"
python -c "from app.ai.perplexity_provider import PerplexityProvider; print('✅ Perplexity provider loaded')"
```

## Start Server

```bash
uvicorn main:app --reload
```

