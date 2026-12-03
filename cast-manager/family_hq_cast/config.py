"""Environment-based configuration. Values are never logged."""

from __future__ import annotations

from pathlib import Path
from typing import Literal
from urllib.parse import urlparse

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]
LOOPBACK_HOSTS = {"127.0.0.1", "localhost", "::1"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="FHQ_",
        env_file=REPO_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    cast_adapter: Literal["simulated", "pychromecast"] = "simulated"
    # "development" = unpublished app ID, works only on registered test devices.
    cast_mode: Literal["development", "published"] = "development"
    cast_app_id: str | None = Field(default=None, max_length=64)
    receiver_url: str | None = Field(default=None, max_length=300)
    cast_manager_url: str = "http://127.0.0.1:18765"
    cast_allow_lan: bool = False
    cast_op_timeout: float = Field(default=10.0, gt=0, le=60)
    cast_discovery_timeout: float = Field(default=6.0, gt=0, le=30)

    @field_validator("cast_app_id", "receiver_url", mode="before")
    @classmethod
    def _empty_to_none(cls, v: object) -> object:
        return None if isinstance(v, str) and not v.strip() else v

    @field_validator("cast_app_id")
    @classmethod
    def _app_id_shape(cls, v: str | None) -> str | None:
        if v is not None and not v.replace("-", "").isalnum():
            raise ValueError("FHQ_CAST_APP_ID must be alphanumeric")
        return v

    @field_validator("receiver_url")
    @classmethod
    def _receiver_https(cls, v: str | None) -> str | None:
        if v is not None and urlparse(v).scheme != "https":
            raise ValueError("FHQ_RECEIVER_URL must be an https URL")
        return v

    @property
    def bind_host(self) -> str:
        return urlparse(self.cast_manager_url).hostname or "127.0.0.1"

    @property
    def bind_port(self) -> int:
        return urlparse(self.cast_manager_url).port or 18765

    def check_bind(self) -> None:
        """Refuse non-loopback binding unless explicitly allowed (privacy steering)."""
        if self.bind_host not in LOOPBACK_HOSTS and not self.cast_allow_lan:
            raise ValueError(
                "Cast Manager binds to loopback by default. Set FHQ_CAST_ALLOW_LAN=true to expose it."
            )
