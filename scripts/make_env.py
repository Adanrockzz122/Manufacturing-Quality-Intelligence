"""Create .env with a random database password. An existing file is left alone.

Usage: uv run python scripts/make_env.py
"""

import secrets
import sys
from pathlib import Path

ENV = Path(__file__).resolve().parent.parent / ".env"


def main() -> int:
    try:
        with ENV.open("x", encoding="utf-8") as file:
            file.write(f"MQI_DB_PASSWORD={secrets.token_urlsafe(24)}\n")
    except FileExistsError:
        print(".env already exists. Nothing changed.")
        return 0
    print("Created .env with a new database password. Git ignores it.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
