# app/features/hubspot_integration/engine.py
import pandas as pd
import requests
from app.config import settings  # <-- use settings

HUBSPOT_API_KEY = settings.HUBSPOT_API_KEY
HUBSPOT_URL = f"https://api.hubapi.com/crm/v3/objects/contacts?hapikey={HUBSPOT_API_KEY}"

def push_leads_to_hubspot(csv_file) -> list:
    """
    Push CSV leads to HubSpot.
    Returns a list of results per row.
    """
    df = pd.read_csv(csv_file)
    results = []

    for index, row in df.iterrows():
        data = {
            "properties": {
                "email": row["email"],
                "firstname": row["firstname"],
                "lastname": row["lastname"],
                "phone": row["phone"],
                "city": row["city"],
                "state": row["state"],
                "budget": str(row["budget"]),
                "property_type": row["property_type"],
                "bedrooms": str(row["bedrooms"]),
                "bathrooms": str(row["bathrooms"]),
                "buying_timeframe": row["buying_timeframe"],
                "lead_status": row["lead_status"],
                "lifecyclestage": row["lifecyclestage"]
            }
        }

        response = requests.post(HUBSPOT_URL, json=data)
        results.append({
            "index": index,
            "status_code": response.status_code,
            "response": response.json()
        })

    return results
