"""Run the API, or write its description for the interface to be generated from.

Usage:
  uv run python -m mqi.api serve
  uv run python -m mqi.api openapi
"""

import argparse
import json
import logging
import sys
from pathlib import Path

import uvicorn
from pydantic import SecretStr

from mqi.api.app import create_app
from mqi.config import Settings

OPENAPI = Path(__file__).resolve().parents[3] / "docs" / "openapi.json"


def openapi_text() -> str:
    """The API's description. It does not depend on the database, so no password is needed."""
    app = create_app(Settings(db_password=SecretStr("unused")))
    return json.dumps(app.openapi(), indent=2) + "\n"


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="mqi.api")
    parser.add_argument("action", choices=["serve", "openapi"])
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--host", default="127.0.0.1", help="only containers need to change this")
    options = parser.parse_args(arguments)
    if options.action == "openapi":
        OPENAPI.write_text(openapi_text(), encoding="utf-8", newline="\n")
        print(f"wrote {OPENAPI.name}")
        return 0
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    # There is no login, so it must not be exposed to other computers as it is.
    uvicorn.run(
        create_app(), host=options.host, port=options.port, access_log=False, server_header=False
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
