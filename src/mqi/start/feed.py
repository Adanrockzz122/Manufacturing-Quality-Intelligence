"""Send parts to a live table, one by one, as a running line would.

Usage:
  python -m mqi.start.feed --table NUMBER [--every 1.0] [--from 1] [--address http://localhost:8080]
  python -m mqi.start.feed --table NUMBER --folder PATH

Without --folder it plays SECOM in its own order, faster than it was made. With --folder it
watches a folder for CSV files with the same columns as the table, and sends each new one.
"""

import argparse
import csv
import json
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any

import pandas as pd

from mqi.config import Settings
from mqi.data.columns import FAILED, PART_ID, SIGNALS, TESTED_AT
from mqi.data.convert import parts_path


def send(address: str, table: int, rows: list[dict[str, Any]]) -> dict[str, Any]:
    request = urllib.request.Request(
        f"{address}/api/datasets/{table}/parts",
        data=json.dumps(rows).encode(),
        headers={"content-type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=30) as answer:
        result: dict[str, Any] = json.loads(answer.read())
        return result


def from_secom(row: pd.Series) -> dict[str, Any]:
    return {
        "time": row[TESTED_AT].isoformat(),
        "name": f"SECOM {row[PART_ID]}",
        "result": "1" if row[FAILED] else "-1",
        "values": {s: None if pd.isna(row[s]) else float(row[s]) for s in SIGNALS},
    }


def from_file(path: Path) -> list[dict[str, Any]]:
    with path.open(encoding="utf-8", newline="") as file:
        rows = list(csv.DictReader(file))
    return [
        {
            "time": row.pop("time"),
            "name": row.pop("name", None) or None,
            "result": row.pop("result", None) or None,
            "values": {k: float(v) if v.strip() else None for k, v in row.items()},
        }
        for row in rows
    ]


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="mqi.start.feed")
    parser.add_argument("--table", type=int, required=True)
    parser.add_argument("--address", default="http://localhost:8080")
    parser.add_argument("--every", type=float, default=1.0, help="seconds between parts")
    parser.add_argument("--from", dest="start", type=int, default=1, help="first SECOM part")
    parser.add_argument("--folder", type=Path, help="send CSV files that appear here")
    options = parser.parse_args(arguments)
    if options.folder:
        seen: set[Path] = set()
        print(f"Watching {options.folder}. Stop with Ctrl+C.")
        while True:
            for path in sorted(options.folder.glob("*.csv")):
                if path not in seen:
                    seen.add(path)
                    print(path.name, send(options.address, options.table, from_file(path)))
            time.sleep(options.every)
    parts = pd.read_parquet(parts_path(Settings().data_dir))
    for _, row in parts.iloc[options.start - 1 :].iterrows():
        answer = send(options.address, options.table, [from_secom(row)])
        print(f"part {row[PART_ID]}: {answer['parts']} in the table")
        time.sleep(options.every)
    return 0


if __name__ == "__main__":
    sys.exit(main())
