# app/features/auth/dependencies.py
from fastapi import Depends, Header, HTTPException
from jose import JWTError, jwt

from app.config import settings


def get_current_user(authorization: str = Header(...)):
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid auth header")

    token = authorization.replace("Bearer ", "")

    try:
        payload = jwt.decode(
            token,
            settings.SUPABASE_JWT_SECRET,
            algorithms=["HS256"],
            audience="authenticated",
        )
        return payload  # THIS IS A DICT
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
