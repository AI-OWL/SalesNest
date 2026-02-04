"""
Authentication Data Transfer Objects (DTOs)
"""

from pydantic import BaseModel, EmailStr


class SignUpRequest(BaseModel):
    """Schema for user registration"""

    email: EmailStr
    password: str
    full_name: str


class SignInRequest(BaseModel):
    """Schema for user login"""

    email: EmailStr
    password: str


class AuthResponse(BaseModel):
    """Schema for authentication response"""

    access_token: str
    token_type: str = "bearer"
    user: dict


class ConvertAnonRequest(BaseModel):
    """Schema for converting an anonymous user to a permanent user"""

    email: EmailStr
    password: str
    full_name: str


class UserDTO(BaseModel):
    id: str
    email: str
