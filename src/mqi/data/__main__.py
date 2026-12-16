"""Build the parts table from nothing, and check it.

The table is written only if validation finds no errors.

Usage: uv run python -m mqi.data [--from-file secom.zip]
"""

import argparse
import sys
from pathlib import Path

from mqi.config import Settings
from mqi.data.acquire import AcquireError, acquire
from mqi.data.columns import FAILED, TESTED_AT
from mqi.data.convert import ConvertError, parts_path, read_archive, write_table
from mqi.data.validate import validate


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="mqi.data", description="Build the SECOM parts table.")
    parser.add_argument("--from-file", type=Path, help="use this copy of secom.zip")
    options = parser.parse_args(arguments)
    settings = Settings()
    try:
        archive = acquire(settings.data_dir / "raw", options.from_file)
        table = read_archive(archive)
    except (AcquireError, ConvertError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    report = validate(table)
    print(report)
    if not report.ok:
        return 1
    path = parts_path(settings.data_dir)
    write_table(table, path)
    period = f"{table[TESTED_AT].min():%Y-%m-%d} to {table[TESTED_AT].max():%Y-%m-%d}"
    print(f"{path}: {len(table)} parts, {table[FAILED].sum()} failed, {period}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
