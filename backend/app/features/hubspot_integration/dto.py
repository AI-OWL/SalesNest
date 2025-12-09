# app/features/hubspot_integration/dto.py
from pydantic import BaseModel
from fastapi import UploadFile

class CSVUpload(BaseModel):
    file: UploadFile
