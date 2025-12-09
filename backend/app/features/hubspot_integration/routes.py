# app/features/hubspot_integration/routes.py
from fastapi import APIRouter, UploadFile, File, HTTPException
from .engine import push_leads_to_hubspot

router = APIRouter()

@router.post("/import-leads")
async def import_leads(file: UploadFile = File(...)):
    """
    Upload CSV file and push leads to HubSpot
    """
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="File must be a CSV")

    results = push_leads_to_hubspot(file.file)
    return {"import_results": results}
