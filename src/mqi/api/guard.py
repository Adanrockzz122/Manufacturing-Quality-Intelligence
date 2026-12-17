"""Protection for an API without a login, meant for one computer."""

import threading
import time
from collections import deque
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import Response
from starlette.middleware.trustedhost import TrustedHostMiddleware

from mqi.api.errors import respond

# Only these names reach the API. Otherwise a web page could point its own address at this
# computer and use the visitor's browser to read results or delete scenarios.
LOCAL_HOSTS = ["localhost", "127.0.0.1"]

# The largest real request is 590 signals, well under 20 kB.
MAX_BODY = 100_000

HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), geolocation=(), microphone=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
}
# Inline styles are needed by the chart and menu libraries. Inline scripts are not allowed.
POLICY = (
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
    "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
)
# FastAPI's documentation page loads its viewer from a public address and starts it inline.
DOCS_POLICY = (
    "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
    "img-src 'self' data: https://fastapi.tiangolo.com; frame-ancestors 'none'"
)


class RateLimit:
    """At most so many calls a minute, for the endpoints that compute something each time."""

    def __init__(self, calls: int, clock: Callable[[], float] = time.monotonic) -> None:
        self.calls = calls
        self.clock = clock
        self.recent: deque[float] = deque()
        self.lock = threading.Lock()

    def __call__(self) -> None:
        with self.lock:
            now = self.clock()
            while self.recent and now - self.recent[0] >= 60:
                self.recent.popleft()
            if len(self.recent) >= self.calls:
                wait = int(60 - (now - self.recent[0])) + 1
                raise HTTPException(
                    429,
                    f"Too many requests. Try again in {wait} s.",
                    headers={"Retry-After": str(wait)},
                )
            self.recent.append(now)


def install(app: FastAPI) -> None:
    @app.middleware("http")
    async def protect(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        response: Response
        if request.method == "POST" and _too_large(request.headers.get("content-length")):
            response = respond(413, "too_large", "The request is too large, or gives no length.")
        else:
            response = await call_next(request)
        response.headers.update(HEADERS)
        docs = request.url.path == app.docs_url
        response.headers["Content-Security-Policy"] = DOCS_POLICY if docs else POLICY
        return response

    app.add_middleware(TrustedHostMiddleware, allowed_hosts=LOCAL_HOSTS)


def _too_large(length: str | None) -> bool:
    return length is None or not length.isdigit() or int(length) > MAX_BODY
