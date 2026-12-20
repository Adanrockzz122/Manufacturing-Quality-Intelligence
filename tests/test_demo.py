"""The online demo: which requests get a file, how the API is asked, and what is packed."""

import asyncio
import io
import sys
import zipfile
from pathlib import Path

import pandas as pd
import pytest
from fastapi import FastAPI, Request

from mqi.demo.__main__ import file_name, shape, tidy, usual_requests
from mqi.demo.ask import ask, canonical
from mqi.demo.browser import packed, unpacked
from mqi.demo.wheels import compiled

KNOWN = {
    "events": {"events": [{"event": 1}]},
    "drift": {"periods": [{"period": 0}]},
    "replay": [{"parts": 294}],
    "model": {"health": [{"scored_by": "holdout"}]},
    "subjects": ["model"],
    "differed": ["S060"],
}


def test_files_need_no_encoding_and_are_told_apart() -> None:
    names = [file_name(*tidy(request)) for request in usual_requests(60, KNOWN)]
    assert len(set(names)) == len(names)
    for name in names:
        assert all(c.isascii() and (c.isalnum() or c in "-_.~/") for c in name), name


def test_settings_are_put_in_one_order() -> None:
    assert tidy("parts?limit=1&a=2") == ("parts", "a=2&limit=1")
    assert file_name("parts", "a=2&limit=1") == "parts~a-2~limit-1"
    assert file_name("openapi.json", "") == "openapi"
    assert shape("parts/1398/neighbours") == "parts/#/neighbours"
    assert shape("onsets/S060") == "onsets/#"
    assert canonical({"b": [1, None], "a": "é"}) == '{"a":"é","b":[1,null]}'


def test_the_api_is_asked_as_over_a_network() -> None:
    app = FastAPI()

    @app.post("/api/echo", status_code=201)
    async def echo(request: Request, word: str) -> dict[str, str]:
        return {"word": word, "body": (await request.body()).decode(), "host": request.url.netloc}

    status, headers, body = asyncio.run(ask(app, "POST", "/api/echo?word=a%20b", b"hello"))
    assert status == 201
    assert headers["content-type"] == "application/json"
    assert body == b'{"word":"a b","body":"hello","host":"localhost"}'


def test_packages_hold_bytecode_and_no_tests(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    wheel = io.BytesIO()
    with zipfile.ZipFile(wheel, "w") as files:
        files.writestr("demo_package/__init__.py", "ANSWER = 42\n")
        files.writestr("demo_package/tests/test_it.py", "assert False\n")
        files.writestr("demo_package/table.json", "{}")
    ours = compiled(wheel.getvalue())
    assert ours == compiled(wheel.getvalue())
    with zipfile.ZipFile(io.BytesIO(ours)) as files:
        assert files.namelist() == ["demo_package/__init__.pyc", "demo_package/table.json"]
        files.extractall(tmp_path)
    monkeypatch.syspath_prepend(str(tmp_path))
    __import__("demo_package")
    assert sys.modules["demo_package"].ANSWER == 42


def test_a_table_comes_back_as_it_was() -> None:
    table = pd.DataFrame(
        {
            "part_id": [1, 2],
            "tested_at": pd.to_datetime(["2008-07-19", "2008-07-20"]).astype("datetime64[us]"),
            "failed": [True, False],
            "S001": [1.5, None],
        }
    )
    pd.testing.assert_frame_equal(unpacked(io.BytesIO(packed(table))), table)
    assert list(unpacked(io.BytesIO(packed(table)), ["S001"])) == ["S001"]
