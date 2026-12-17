from mqi.api import __main__ as command


def test_published_description_is_current() -> None:
    """If this fails, run: uv run python -m mqi.api openapi"""
    assert command.OPENAPI.read_text(encoding="utf-8") == command.openapi_text()
