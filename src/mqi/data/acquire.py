"""Download the SECOM archive from UCI and refuse anything but the expected file."""

import hashlib
import http.client
import os
import shutil
import tempfile
import urllib.request
from pathlib import Path
from typing import BinaryIO

SOURCE_URL = "https://archive.ics.uci.edu/static/public/179/secom.zip"
SHA256 = "eea568baf3c2229096d7d294cf0b096b5502bd96d92c0b80a65b84714059be8e"
ARCHIVE_NAME = "secom.zip"
TIMEOUT_SECONDS = 60


class AcquireError(Exception):
    """The archive could not be obtained or is not the expected file."""


def sha256_of(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def acquire(raw_dir: Path, local_copy: Path | None = None) -> Path:
    """Return the path of a verified archive in raw_dir.

    A verified archive already in raw_dir is reused. Otherwise it is copied from
    local_copy if given, or downloaded. An unverified file never reaches raw_dir.
    """
    target = raw_dir / ARCHIVE_NAME
    if target.exists() and sha256_of(target) == SHA256:
        return target

    raw_dir.mkdir(parents=True, exist_ok=True)
    handle, name = tempfile.mkstemp(dir=raw_dir, suffix=".part")
    partial = Path(name)
    try:
        with os.fdopen(handle, "wb") as out:
            _fetch(out, local_copy)
        actual = sha256_of(partial)
        if actual != SHA256:
            raise AcquireError(
                f"{local_copy or SOURCE_URL} is not the expected SECOM archive.\n"
                f"Expected SHA-256 {SHA256}\n     but got {actual}"
            )
        partial.replace(target)
    finally:
        partial.unlink(missing_ok=True)
    return target


def _fetch(out: BinaryIO, local_copy: Path | None) -> None:
    try:
        if local_copy is not None:
            with local_copy.open("rb") as source:
                shutil.copyfileobj(source, out)
        else:
            with urllib.request.urlopen(SOURCE_URL, timeout=TIMEOUT_SECONDS) as response:
                shutil.copyfileobj(response, out)
    except (OSError, http.client.HTTPException) as error:
        hint = "" if local_copy else "\nIf you have a copy of secom.zip, pass it with --from-file."
        raise AcquireError(f"Could not read {local_copy or SOURCE_URL}: {error}{hint}") from error
