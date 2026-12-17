"""Serve the built interface beside the API, so that one address does both."""

from pathlib import Path

from fastapi import FastAPI
from starlette.exceptions import HTTPException
from starlette.responses import Response
from starlette.staticfiles import StaticFiles
from starlette.types import Scope


class Interface(StaticFiles):
    """Files as they are, and the interface itself for its own addresses, such as /signals."""

    async def get_response(self, path: str, scope: Scope) -> Response:
        # Windows gives backslashes here.
        parts = Path(path).parts
        if parts[:1] == ("api",):
            raise HTTPException(404, "There is nothing at this address.")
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


def install(app: FastAPI, folder: Path) -> None:
    app.mount("/", Interface(directory=folder, html=True), name="interface")
