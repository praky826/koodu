"""Random 128-bit ids, so they never show order or count (CONTRACTS 2)."""

import hashlib
import secrets


def new_id() -> str:
    return secrets.token_hex(16)


def token() -> str:
    return secrets.token_urlsafe(32)


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()
