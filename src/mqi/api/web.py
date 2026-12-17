"""Serve the built interface beside the API, so that one address does both."""

from pathlib import Path

from fastapi import FastAPI
from starlette.exceptions import HTTPException
from starlette.responses import Response
from starlette.routing import Match, Mount
from starlette.staticfiles import StaticFiles
from starlette.types import Scope


class Interface(StaticFiles):
    """Files as they are, and the interface itself for its own addresses, such as /signals."""

    async def get_response(self, path: str, scope: Scope) -> Response:
        # Windows gives backslashes here.
        parts = Path(path).parts
        try:
            response = await super().get_response(path, scope)
        except HTTPException as error:
            # A missing file is a mistake. Anything else is an address the interface handles.
            if error.status_code != 404 or Path(path).suffix:
                raise
            response = await super().get_response("index.html", scope)
            parts = ()
        # File names under assets change with their content. Everything else is checked each time.
        fixed = parts[:1] == ("assets",)
        response.headers["Cache-Control"] = (
            "public, max-age=31536000, immutable" if fixed else "no-cache"
        )
        return response


class InterfaceMount(Mount):
    """Leaves everything under /api to the API, so that it gives its own errors."""

    def matches(self, scope: Scope) -> tuple[Match, Scope]:
        if scope.get("path", "").startswith("/api/"):
            return Match.NONE, {}
        return super().matches(scope)


def install(app: FastAPI, folder: Path) -> None:
    files = Interface(directory=folder, html=True)
    app.router.routes.append(InterfaceMount("/", app=files, name="interface"))
