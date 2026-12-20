"""Run the API, or write its description for the interface to be generated from.

Usage:
  uv run python -m mqi.api serve
  uv run python -m mqi.api openapi
  uv run python -m mqi.api account --name NAME --role viewer|engineer|approver
"""

import argparse
import getpass
import json
import logging
import sys
from pathlib import Path

import uvicorn
from pydantic import SecretStr
from sqlalchemy.orm import Session

from mqi.api import people
from mqi.api.app import create_app
from mqi.config import Settings
from mqi.db.engine import make_engine

DOCS = Path(__file__).resolve().parents[3] / "docs"
OPENAPI = DOCS / "openapi.json"
OVERVIEW = DOCS / "API.md"


def openapi_text() -> str:
    """The API's description. It does not depend on the database, so no password is needed."""
    app = create_app(Settings(db_password=SecretStr("unused")))
    return json.dumps(app.openapi(), indent=2) + "\n"


def overview_text() -> str:
    """Every address in one page, for people who read the repository and do not run it."""
    description = json.loads(openapi_text())
    groups: dict[str, list[str]] = {}
    for path, methods in description["paths"].items():
        for method, operation in methods.items():
            about = " ".join(operation["description"].split()).partition(". ")[0].rstrip(".")
            group = operation.get("tags", ["monitoring"])[0]
            groups.setdefault(group, []).append(f"| {method.upper()} | `{path}` | {about} |")
    lines = [
        "# API",
        "",
        "<!-- Written by `uv run python -m mqi.api openapi`. Change the routes, not this file. -->",
        "",
        f"{sum(map(len, groups.values()))} endpoints, all under `/api`. The full contract, with "
        "every field and limit, is in [openapi.json](openapi.json), and the product shows it at "
        "`/reference`.",
        "",
        "- **Where it answers:** on `localhost` only. The [online demo](HOSTING.md) has no "
        "server: the same code answers inside the visitor's browser.",
        '- **Errors:** always `{"error": {"code", "message", "details"}}`.',
        "- **Risk scores** come with a caution that carries the holdout result.",
        "- **Limits:** sizes of pages and requests, and how often it computes.",
    ]
    for group, rows in sorted(groups.items()):
        lines += ["", f"## {group.capitalize()}", "", "| Method | Address | What it gives |"]
        lines += ["|---|---|---|", *rows]
    return "\n".join(lines) + "\n"


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="mqi.api")
    parser.add_argument("action", choices=["serve", "openapi", "account"])
    parser.add_argument("--name", help="whose account to make, or to give a new password")
    parser.add_argument("--role", choices=["viewer", "engineer", "approver"], default="viewer")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--host", default="127.0.0.1", help="only containers need to change this")
    options = parser.parse_args(arguments)
    if options.action == "openapi":
        OPENAPI.write_text(openapi_text(), encoding="utf-8", newline="\n")
        OVERVIEW.write_text(overview_text(), encoding="utf-8", newline="\n")
        print(f"wrote {OPENAPI.name} and {OVERVIEW.name}")
        return 0
    if options.action == "account":
        return _account(options.name, options.role)
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    # There is no login, so it must not be exposed to other computers as it is.
    uvicorn.run(
        create_app(), host=options.host, port=options.port, access_log=False, server_header=False
    )
    return 0


def _account(name: str | None, role: people.Role) -> int:
    """The password is typed, so that it never shows in a command's history."""
    if not name:
        print("error: give a --name", file=sys.stderr)
        return 1
    password = getpass.getpass(f"Password for {name}: ")
    if password != getpass.getpass("Again: "):
        print("error: the two differ", file=sys.stderr)
        return 1
    engine = make_engine(Settings())
    try:
        with Session(engine) as db:
            people.add_account(db, name, role, password)
    except ValueError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    finally:
        engine.dispose()
    print(f"{name} can now sign in as {role}, if MQI_SIGN_IN is on.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
