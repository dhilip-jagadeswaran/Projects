from typing import Literal

from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    id: str
    username: str
    display_name: str
    role: Literal["mother", "admin"]
    preferred_lang: Literal["en", "ta"]
    is_active: bool

    model_config = {"from_attributes": True}


class UpdateLanguageRequest(BaseModel):
    preferred_lang: Literal["en", "ta"]


class CreateUserRequest(BaseModel):
    username: str = Field(min_length=2, max_length=64)
    display_name: str = Field(min_length=1, max_length=120)
    role: Literal["mother", "admin"]
    preferred_lang: Literal["en", "ta"] = "en"
    password: str = Field(min_length=8, max_length=128)


class ResetPasswordRequest(BaseModel):
    password: str = Field(min_length=8, max_length=128)


class DevLoginRequest(BaseModel):
    role: Literal["mother", "admin"]

