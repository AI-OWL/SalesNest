from fastapi import APIRouter, UploadFile, File, HTTPException
from .engine import HubSpotEngine

router = APIRouter()

@router.post("/import")
async def import_csv(file: UploadFile = File(...)):
    """
    Upload CSV and import all rows to HubSpot Contacts API.
    """

    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="File must be a CSV")

    engine = HubSpotEngine()
    results = await engine.process_csv(file.file)

    return results
