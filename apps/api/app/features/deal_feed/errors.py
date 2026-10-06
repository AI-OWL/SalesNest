"""Errors the Deal Feed service returns to routes. Routes map these to HTTP."""


class DealFeedError(Exception):
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail
