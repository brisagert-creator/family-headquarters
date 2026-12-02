"""Structured errors. Messages must never contain network addresses, serials, or tokens."""

from __future__ import annotations

from typing import Any

# Codes: invalid_input, not_found, timeout, unreachable, adapter_error, misconfigured,
# invalid_transition, not_running
RETRYABLE_CODES = frozenset({"timeout", "unreachable"})


class CastError(Exception):
    def __init__(self, code: str, message: str, *, retryable: bool | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.retryable = code in RETRYABLE_CODES if retryable is None else retryable

    def to_dict(self) -> dict[str, Any]:
        return {"code": self.code, "message": self.message, "retryable": self.retryable}
