"""
Authentication Data Transfer Objects (DTOs)
"""

from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator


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


class ForgotPasswordRequest(BaseModel):
    """Request a password reset email."""

    email: EmailStr


class UserDTO(BaseModel):
    id: str
    email: str


DifficultyLevel = Literal["beginner", "intermediate", "advanced"]


class UpdateMeProfileBody(BaseModel):
    """Normalized profile patch from Settings — persisted on SQLAlchemy `profiles`."""

    full_name: str = Field(..., min_length=1, max_length=500)
    job_title: str = Field(default="", max_length=255)
    phone: str = Field(default="", max_length=128)
    timezone: str = Field(default="", max_length=128)
    language: str = Field(default="en", max_length=32)
    default_difficulty: DifficultyLevel = "intermediate"

    @field_validator("full_name", "job_title", "phone", "timezone", "language", mode="before")
    @classmethod
    def _strip(cls, v: object) -> object:
        return v.strip() if isinstance(v, str) else v
