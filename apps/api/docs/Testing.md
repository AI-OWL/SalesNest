## One time setup: rebuild the API_URL

cd /Users/mukeshreddy/Developer/AIOWL/SalesNest
rm -rf apps/api/venv
python3.11 -m venv apps/api/venv
apps/api/venv/bin/pip install -U pip
apps/api/venv/bin/pip install -r apps/api/requirements.txt

## Auto-fix lint and imports

make fix 


## Auto-fix lint and imports

./scripts/verify.sh --full

## run seperately

# Backend formatting

cd apps/api && venv/bin/black . && venv/bin/isort . && cd ../..

# Frontend lint fix
cd frontend && npm run lint:fix && cd ..

# What CI checks
cd frontend && npm run lint && npm run build && cd ..
cd apps/api && venv/bin/black --check . && venv/bin/isort --check-only . && venv/bin/pytest