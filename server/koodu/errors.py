"""The one error shape: {"error": {"code", "message_key"}} (CONTRACTS 2)."""

CODES = {
    400: "invalid",
    401: "signed_out",
    403: "forbidden",
    404: "not_found",
    409: "conflict",
    410: "gone",
    413: "too_big",
    429: "slow_down",
    503: "unavailable",
}


class ApiError(Exception):
    def __init__(self, status: int, message_key: str | None = None):
        self.status = status
        self.code = CODES[status]
        self.message_key = message_key or f"errors.{self.code}"
        super().__init__(self.code)

    def body(self) -> dict:
        return {"error": {"code": self.code, "message_key": self.message_key}}
