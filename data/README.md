# data/

Everything here except this file is git-ignored. Never force-add data.

| Directory (created by `uv run python -m mqi.data`) | Contents |
|---|---|
| `raw/` | Files exactly as downloaded, never edited |
| `interim/` | `parts.parquet`, the typed parts table |
| `processed/` | Feature tables and split assignments |

Source, credit and schema: [docs/DATA_DICTIONARY.md](../docs/DATA_DICTIONARY.md).
