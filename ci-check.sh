set -e  # Exit on error

echo "Validating Frontend..."
cd frontend
npm ci
echo "  → ESLint (next lint)..."
npm run lint -- --max-warnings 9999
echo "  → Production build..."
npm run build
echo "Frontend build validation passed"
cd ..

echo ""
echo "Validating Backend Code Quality..."
cd apps/api
export PYTHONPATH="../training-hub:."

# Check if Python is available
if ! command -v python3 &> /dev/null; then
    echo "Python 3 not found. Skipping backend tests."
    echo "Install Python 3.11+ to test backend locally."
    exit 0
fi

# Install dependencies
echo "Installing backend dependencies..."
python3 -m pip install --upgrade pip --quiet
python3 -m pip install -r requirements.txt --quiet
python3 -m pip install black isort pytest --quiet

# Check formatting
echo "  → Validating code formatting (Black)..."
python3 -m black --check . || (echo "Code formatting validation failed. Run 'python3 -m black .' to fix." && exit 1)

echo "  → Validating import sorting (isort)..."
python3 -m isort --check-only . || (echo "Import sorting validation failed. Run 'python3 -m isort .' to fix." && exit 1)

# Try to import (with minimal env vars)
echo "  → Verifying application module imports..."
export DATABASE_URL="postgresql://test:test@localhost/test"
export SUPABASE_URL="https://test.supabase.co"
export SUPABASE_ANON_KEY="test_key"
export OPENAI_API_KEY="test_key"
export PERPLEXITY_API_KEY="test_key"

python3 -c "from app.config import settings; print('✓ Config imports successfully')" || exit 1
python3 -c "from app.database import get_db_session; print('✓ Database imports successfully')" || exit 1
python3 -c "from main import app; print('✓ Application imports successfully')" || exit 1

echo "Backend validation passed"
cd ..

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "All CI checks passed successfully"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

