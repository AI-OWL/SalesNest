import pandas as pd
import shutil
import tempfile
from .hubspot_provider import HubSpotProvider


class HubSpotEngine:
    """Reads CSV and sends rows to HubSpot."""

    async def process_csv(self, file) -> dict:
        provider = HubSpotProvider()

        # Save uploaded file temporarily
        with tempfile.NamedTemporaryFile(delete=False, suffix=".csv") as tmp:
            shutil.copyfileobj(file, tmp)
            path = tmp.name

        df = pd.read_csv(path)
        results = []

        # Loop through CSV rows
        for index, row in df.iterrows():
            properties = {}

            # Convert each column to HubSpot property
            for col in df.columns:
                value = row[col]
                properties[col] = "" if pd.isna(value) else str(value)

            # Create the contact
            result = await provider.create_contact(properties)
            result["row"] = index
            results.append(result)

        return {"import_results": results}
