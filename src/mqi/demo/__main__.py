"""Prepare the files of the online demo from a loaded product.

Usage: uv run python -m mqi.demo

Needs the database with its results, and `pnpm install` in frontend/. It writes:
  frontend/demo/public/answers   what the API says to the requests of every usual view
  frontend/demo/public/runtime   Python for the browser, the product's code, and its data
  frontend/demo/checks.json      questions with the real API's answers, to compare the two

Only results and the public SECOM readings are written. Nothing that people saved is read.
"""

import asyncio
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tomllib
import urllib.request
from collections.abc import Iterator
from itertools import product
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import FastAPI

from mqi.api.app import create_app
from mqi.api.deps import computing
from mqi.config import Settings
from mqi.data.columns import PART_ID, SIGNALS
from mqi.data.convert import parts_path
from mqi.db.engine import make_engine
from mqi.demo.ask import ask, canonical
from mqi.demo.browser import packed
from mqi.demo.database import copy_results
from mqi.demo.wheels import compiled
from mqi.factory import registry

ROOT = Path(__file__).resolve().parents[3]
DEMO = ROOT / "frontend" / "demo"
PYODIDE = ROOT / "frontend" / "node_modules" / "pyodide"
PYODIDE_FILES = ("pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip")
# What the API imports. Pyodide's own list adds what these need.
PACKAGES = (
    "fastapi", "lightgbm", "numpy", "pandas", "pydantic", "scikit-learn", "scipy",
    "sqlalchemy", "typing-inspection",
)  # fmt: skip
# Plain Python that Pyodide does not offer, at the versions in uv.lock.
EXTRA = ("pydantic-settings", "python-dotenv")
# Addresses whose answers depend on what a visitor saved.
PERSONAL = (
    "records", "scenarios", "datasets", "fleet", "factory/runs", "forecasts", "events/#/similar",
)  # fmt: skip
# The number or the signal in an address.
ABOUT = re.compile(r"(?<=/)(S\d{3}|\d+)(?=/|$)")
PAGE = 50
POLICY = {
    "parts": 1000, "failure_rate": 0.066, "inspected_share": 0.2,
    "inspection_cost": 2, "found_failure_cost": 10, "escaped_failure_cost": 110,
    "caught_share": 1, "false_alarm_share": 0, "false_alarm_cost": 0,
}  # fmt: skip


def usual_requests(parts: int, answers: dict[str, Any]) -> Iterator[str]:
    """Every request that a visitor makes by looking around, without changing a setting."""
    yield from (
        "about", "adaptation", "alarm-budget?per_day=1", "data-quality", "decline", "drift",
        "drift-map", "events", "failure-monitor", "families", "league", "ledger", "me", "methods",
        "model", "onsets", "openapi.json", "overview", "progress", "ready", "reduction", "replay",
        "reproductions", "scenarios", "uncertainty", "whole-process",
        "datasets", "factory/runs", "forecasts", "fleet?budget=1", "records",
        "signals?limit=590", "power?auc=0.6&failure_rate=0.066&likeness=1",
        "fault/S060?fault=step&size=1&at=400&seed=0", "landscape?start=0&bins=120",
        "compare?first=730&last=925&reference=before&reference_first=1&reference_last=392",
    )  # fmt: skip
    yield from (f"lesson?seed={seed}" for seed in range(20))
    for kind in ("ewma", "cusum"):
        yield f"control-chart/S060?kind={kind}&limits=resampled&first=1&last=392"
    for signal in answers["differed"]:
        yield f"control-chart/{signal}?kind=individuals&limits=resampled&first=1&last=392"
    for event in answers["events"]["events"]:
        yield f"events/{event['event']}"
        yield f"events/{event['event']}/similar"
    yield from (f"periods/{p['period']}/shifts" for p in answers["drift"]["periods"])
    yield from (f"replay/{c['parts']}?delay=2" for c in answers["replay"])
    yield from (f"dossier/{s}" for s in answers["subjects"])
    for signal in SIGNALS:
        yield f"signals/{signal}"
        yield f"onsets/{signal}"
    for part, usual in product(range(1, parts + 1), ("before", "whole")):
        yield f"parts/{part}?usual={usual}"
    yield "pairs/1398"
    yield "parts/1398/neighbours?days=2&show_results=false"
    flags = ("false", "true")
    for group in (h["scored_by"] for h in answers["model"]["health"]):
        yield f"capacity/{group}"
        yield f"parts?scored_by={group}&limit=1"
        for show, offset in product(flags, range(0, parts, PAGE)):
            yield f"parts?scored_by={group}&limit={PAGE}&offset={offset}&show_results={show}"
    for result, show, sort, down in product(
        ("all", "failed", "passed"), flags, ("time", "far"), flags
    ):
        for offset in range(0, parts, PAGE):
            yield (
                f"all-parts?result={result}&show_results={show}&sort={sort}"
                f"&descending={down}&limit={PAGE}&offset={offset}"
            )


def usual_questions(answers: dict[str, Any]) -> Iterator[tuple[str, dict[str, Any]]]:
    """Requests sent as a POST that the first look at a screen makes."""
    yield "alerts", {"watch": "readings", "distance": 2, "hold": 2, "families": 5}
    for signal in answers["differed"]:
        yield "challenge", {"claim": "differs", "signal": signal, "period": None}
    yield "loop/step", {"names": ["Temperature", "Pressure", "Time"], "runs": [], "precision": 0.75}
    yield "simulate", POLICY
    yield "simulate/explore", POLICY
    for question in answers["questions"]:
        yield "ask", {"question": question}


def tidy(request: str) -> tuple[str, str]:
    """The address, and its settings in alphabetical order."""
    path, _, query = request.partition("?")
    return path, "&".join(sorted(query.split("&"))) if query else ""


def file_name(path: str, query: str) -> str:
    """Only characters that need no encoding in an address, because servers differ in that."""
    # The API's own description already ends in the ending that every file gets.
    path = path.removesuffix(".json")
    return f"{path}~{query.replace('=', '-').replace('&', '~')}" if query else path


def shape(path: str) -> str:
    """The address without the number or the signal it is about."""
    return ABOUT.sub("#", path)


async def record(app: FastAPI, folder: Path, parts: int) -> int:
    """Write the answers as files, and an index that says which requests have one."""

    async def get(request: str) -> bytes:
        status, _, body = await ask(app, "GET", f"/api/{request}")
        if status != 200:
            raise RuntimeError(f"{request}: {status} {body[:200]!r}")
        return body

    known: dict[str, Any] = {
        name: json.loads(await get(name)) for name in ("events", "drift", "replay", "model")
    }
    overview = json.loads(await get("overview"))
    known["differed"] = [s["signal"] for s in overview["linked_signals"]]
    described = json.loads(await get("openapi.json"))
    subject = described["paths"]["/api/dossier/{subject}"]["get"]["parameters"][0]["schema"]
    known["subjects"] = subject["enum"]
    known["questions"] = QUESTIONS

    index: dict[str, Any] = {"get": {}, "post": {}, "personal": PERSONAL}
    written = 0
    for request in usual_requests(parts, known):
        path, query = tidy(request)
        if shape(path) in PERSONAL:
            body = canonical(EMPTY.get(path, [])).encode()
            query = ""
        else:
            body = await get(request)
            # A page after the last one is never asked for.
            if b'"items":[]' in body:
                continue
        known_as = index["get"].setdefault(shape(path), {"settings": [], "of": []})
        about = ABOUT.search(path)
        for kind, value in (("settings", query), ("of", about and about[0])):
            if value is not None and value not in known_as[kind]:
                known_as[kind].append(value)
        name = folder / f"{file_name(path, query)}.json"
        name.parent.mkdir(parents=True, exist_ok=True)
        name.write_bytes(body)
        written += 1
    for number, (path, question) in enumerate(usual_questions(known)):
        status, _, body = await ask(app, "POST", f"/api/{path}", canonical(question).encode())
        if status != 200:
            raise RuntimeError(f"{path}: {status} {body[:200]!r}")
        index["post"][f"{path} {canonical(question)}"] = f"post/{number}"
        (folder / "post").mkdir(exist_ok=True)
        (folder / "post" / f"{number}.json").write_bytes(body)
        written += 1
    (folder / "index.json").write_text(canonical(index), encoding="utf-8")
    return written


# What a new product says about things that people add, whatever the one that this runs on holds.
EMPTY = {
    "fleet": {"lines": [], "overall": 0, "events": [], "budget": 1, "private": []},
    "forecasts": {
        "forecasts": [], "intact": True, "broken_at": None, "evidence": 1,
        "verdict": registry.verdict(1), "act_at": registry.ACT,
    },
}  # fmt: skip
QUESTIONS = (
    "What changed in early September?",
    "Tell me about S060",
    "Why did failures go up?",
    "How good is the model?",
)


def files_for_python(settings: Settings, runtime: Path) -> None:
    """Everything the visitor's browser needs to run the API itself."""
    folder = runtime / "new"
    home = folder / "pyodide"
    home.mkdir(parents=True)
    for name in PYODIDE_FILES:
        shutil.copy(PYODIDE / name, home / name)
    lock = json.loads((PYODIDE / "pyodide-lock.json").read_text(encoding="utf-8"))
    version = json.loads((PYODIDE / "package.json").read_text(encoding="utf-8"))["version"]
    source = f"https://cdn.jsdelivr.net/pyodide/v{version}/full"
    wanted, needed = list(PACKAGES), {}
    while wanted:
        name = wanted.pop().replace("_", "-")
        if name not in needed:
            needed[name] = lock["packages"][name]
            wanted += needed[name]["depends"]
    for package in needed.values():
        file = package["file_name"]
        ours = compiled(fetch(f"{source}/{file}", package["sha256"]))
        (home / file).write_bytes(ours)
        package["sha256"] = hashlib.sha256(ours).hexdigest()
    (home / "pyodide-lock.json").write_text(canonical(lock | {"packages": needed}), "utf-8")

    wheels = folder / "wheels"
    wheels.mkdir()
    locked = tomllib.loads((ROOT / "uv.lock").read_text(encoding="utf-8"))["package"]
    for name in EXTRA:
        [wheel] = next(p["wheels"] for p in locked if p["name"] == name)
        file = wheel["url"].rsplit("/", 1)[1]
        found = fetch(wheel["url"], wheel["hash"].removeprefix("sha256:"))
        (wheels / file).write_bytes(compiled(found))
    subprocess.run(["uv", "build", "--wheel", "--out-dir", str(wheels)], cwd=ROOT, check=True)
    (wheels / ".gitignore").unlink(missing_ok=True)
    [own] = wheels.glob("mqi-*.whl")
    own.write_bytes(compiled(own.read_bytes()))

    data = folder / "data"
    model = settings.artifacts_dir / "models" / "chosen"
    for file_path, place in (
        (model / "model.joblib", "artifacts/models/chosen/model.joblib"),
        (model / "record.json", "artifacts/models/chosen/record.json"),
    ):
        (data / place).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(file_path, data / place)
    parts = data / "data/interim/parts.parquet"
    parts.parent.mkdir(parents=True)
    parts.write_bytes(packed(pd.read_parquet(parts_path(settings.data_dir))))
    copy_results(make_engine(settings), data / "product.sqlite")

    digest = hashlib.sha256()
    for path in sorted(p for p in folder.rglob("*") if p.is_file()):
        digest.update(path.relative_to(folder).as_posix().encode() + path.read_bytes())
    content: dict[str, Any] = {
        "build": digest.hexdigest()[:16],
        "packages": list(PACKAGES),
        "wheels": sorted(p.name for p in wheels.iterdir()),
        "data": sorted(p.relative_to(data).as_posix() for p in data.rglob("*") if p.is_file()),
    }
    (runtime / "content.json").write_text(canonical(content), encoding="utf-8")
    # A folder for each version, so that no browser mixes files it kept with newer ones.
    folder.rename(runtime / content["build"])


def fetch(address: str, sha256: str) -> bytes:
    """Download a file, and refuse any other than the one in the lockfile. Kept between builds."""
    kept = DEMO / "cache" / sha256
    if not kept.exists():
        with urllib.request.urlopen(address, timeout=120) as answer:
            body: bytes = answer.read()
        if hashlib.sha256(body).hexdigest() != sha256:
            raise RuntimeError(f"{address} is not the file in the lockfile")
        kept.parent.mkdir(parents=True, exist_ok=True)
        kept.write_bytes(body)
    return kept.read_bytes()


async def questions_to_compare(app: FastAPI) -> list[dict[str, Any]]:
    """Work that the browser does itself, with what the real product answers."""
    parts = app.state.shared.parts.set_index(PART_ID)
    readings = [
        {name: float(value) for name, value in parts.loc[part, SIGNALS].dropna().items()}
        for part in (1, 700, 1180, 1327, 1398, 1567)
    ]
    asked: list[tuple[str, str, Any]] = [
        ("GET", "control-chart/S007?kind=cusum&limits=resampled&first=1&last=300", None),
        ("GET", "control-chart/S100?kind=ewma&limits=resampled&first=1&last=392", None),
        ("GET", "compare?first=100&last=300&reference=before", None),
        ("GET", "compare?first=1200&last=1400&reference=previous", None),
        ("GET", "landscape?start=300&end=700&bins=40", None),
        ("GET", "fault/S022?fault=slope&size=2&at=420&seed=3", None),
        ("GET", "power?auc=0.65&failure_rate=0.05&likeness=2", None),
        ("GET", "pairs/700?second=701", None),
        ("GET", "ranges?signals=S060,S001,S206", None),
        ("GET", "replay/1050?delay=5", None),
        ("GET", "all-parts?period=3&sort=far&descending=true&limit=50", None),
        ("GET", "all-parts?start=2008-08-01&end=2008-08-20&show_results=true&limit=50", None),
        ("GET", "parts/export?inspected=78&scored_by=holdout&show_results=true", None),
        ("GET", "overview", None),
        ("GET", "periods/5/shifts", None),
        ("GET", "parts/5/neighbours?days=3&show_results=true", None),
        ("POST", "challenge", {"claim": "shifted", "signal": "S206", "period": 6}),
        ("POST", "challenge", {"claim": "differs", "signal": "S022"}),
        ("POST", "alerts", {"watch": "readings", "distance": 3, "hold": 1, "families": 3}),
        ("POST", "simulate", POLICY | {"inspected_share": 0.35}),
        ("POST", "ask", {"question": "What changed around 20 August?"}),
        *(("POST", "score", {"signals": values}) for values in readings),
    ]
    found = []
    for method, request, body in asked:
        sent = canonical(body).encode() if body is not None else b""
        status, _, answer = await ask(app, method, f"/api/{request}", sent)
        if status != 200:
            raise RuntimeError(f"{request}: {status} {answer[:200]!r}")
        text = answer.decode()
        found.append({"method": method, "request": request, "body": body, "answer": text})
    return found


async def build() -> None:
    settings = Settings()
    public = DEMO / "public"
    if public.exists():
        shutil.rmtree(public)
    app = create_app(settings)
    # The limit protects a server from visitors, and here there are none.
    app.dependency_overrides[computing] = lambda: None
    async with app.router.lifespan_context(app):
        about = json.loads((await ask(app, "GET", "/api/about"))[2])
        written = await record(app, public / "answers", about["parts"])
        print(f"{written} answers")
        compared = await questions_to_compare(app)
    (DEMO / "checks.json").write_text(json.dumps(compared), encoding="utf-8")
    files_for_python(settings, public / "runtime")
    size = sum(p.stat().st_size for p in public.rglob("*") if p.is_file())
    print(f"{size / 1e6:.0f} MB in {public.relative_to(ROOT)}")


def main() -> int:
    if not PYODIDE.exists():
        print("error: run `pnpm install` in frontend/ first", file=sys.stderr)
        return 1
    asyncio.run(build())
    return 0


if __name__ == "__main__":
    sys.exit(main())
