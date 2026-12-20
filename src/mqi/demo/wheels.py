"""Make Python packages start quickly in a browser.

A browser unpacks and compiles every package again on each visit. Here that is done once: source
becomes bytecode, and what only developers of the packages need is left out.
"""

import io
import re
import zipfile
from importlib import _bootstrap_external, util

# Tests, headers and type descriptions. numpy and pandas offer some tests as part of themselves.
UNUSED = re.compile(
    r"(^|/)(tests|_examples|include)/|\.(pyi|h|hpp|pxd|pyx|c|cpp|a|lib|pxi|template)$"
)
KEPT = re.compile(r"^(numpy/testing|numpy/_core/tests/_natype|pandas/_testing)")


def compiled(wheel: bytes) -> bytes:
    """The same package with bytecode in place of source, for this version of Python."""
    made = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(wheel)) as old, zipfile.ZipFile(made, "w") as new:
        for entry in old.infolist():
            name = entry.filename
            if entry.is_dir() or (UNUSED.search(name) and not KEPT.match(name)):
                continue
            content = old.read(entry)
            if name.endswith(".py"):
                try:
                    code = compile(content, name, "exec", dont_inherit=True, optimize=0)
                except SyntaxError:
                    pass  # An example for another Python, kept as it is.
                else:
                    name += "c"
                    content = _bytecode(code, content)
            # A fixed date, so that the same package always gives the same file.
            place = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            new.writestr(place, content, zipfile.ZIP_DEFLATED, 9)
    return made.getvalue()


def _bytecode(code: object, source: bytes) -> bytes:
    found: bytes = _bootstrap_external._code_to_hash_pyc(  # type: ignore[attr-defined]
        code, util.source_hash(source), False
    )
    return found
