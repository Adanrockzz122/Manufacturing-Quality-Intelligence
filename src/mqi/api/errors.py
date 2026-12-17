"""One shape for every error, and one log line for every request."""

import json
import logging
import time
import uuid
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from sqlalchemy.exc import OperationalError
from starlette.exceptions import HTTPException as StarletteHTTPException

from mqi.api.models import ErrorDetail, ErrorResponse

log = logging.getLogger("mqi.api")

CODES = {
    404: "not_found",
    405: "method_not_allowed",
    409: "conflict",
    413: "too_large",
    422: "invalid_request",
    429: "too_many_requests",
    503: "unavailable",
}


def problem(status: int, message: str) -> HTTPException:
    return HTTPException(status, message)


def install(app: FastAPI) -> None:
    @app.middleware("http")
    async def record(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        started, request_id = time.perf_counter(), uuid.uuid4().hex
        status = 500
        try:
            response = await call_next(request)
            status = response.status_code
            response.headers["X-Request-ID"] = request_id
            return response
        except Exception:
            # The reason goes to the log. The reader gets an id to quote, and no internals.
            log.exception("request %s failed", request_id)
            response = respond(500, "internal", f"Something went wrong. Reference: {request_id}")
            response.headers["X-Request-ID"] = request_id
            return response
        finally:
            log.info(
                json.dumps(
                    {
                        "request_id": request_id,
                        "method": request.method,
                        "path": request.url.path,
                        "status": status,
                        "ms": round((time.perf_counter() - started) * 1000, 1),
                    }
                )
            )

    @app.exception_handler(StarletteHTTPException)
    async def known(_request: Request, error: StarletteHTTPException) -> JSONResponse:
        response = respond(error.status_code, CODES.get(error.status_code, "error"), error.detail)
        response.headers.update(error.headers or {})
        return response

    @app.exception_handler(RequestValidationError)
    async def invalid(_request: Request, error: RequestValidationError) -> JSONResponse:
        details = [
            f"{'.'.join(map(str, item['loc'][1:])) or item['loc'][0]}: {item['msg']}"
            for item in error.errors()
        ]
        return respond(422, "invalid_request", "The request is not valid.", details)

    @app.exception_handler(OperationalError)
    async def no_database(_request: Request, _error: OperationalError) -> JSONResponse:
        return respond(503, "unavailable", "The database cannot be reached.")


def respond(status: int, code: str, message: str, details: list[str] | None = None) -> JSONResponse:
    body = ErrorResponse(error=ErrorDetail(code=code, message=message, details=details or []))
    return JSONResponse(body.model_dump(), status)
