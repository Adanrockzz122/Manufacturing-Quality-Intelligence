"""Column names shared by every module that reads the parts table."""

N_SIGNALS = 590

PART_ID = "part_id"
TESTED_AT = "tested_at"
FAILED = "failed"


def signal_name(position: int) -> str:
    """Name the signal at a 1-based column position, for example 60 -> "S060"."""
    if not 1 <= position <= N_SIGNALS:
        raise ValueError(f"signal position must be 1 to {N_SIGNALS}, got {position}")
    return f"S{position:03d}"


SIGNALS = [signal_name(i) for i in range(1, N_SIGNALS + 1)]
COLUMNS = [PART_ID, TESTED_AT, FAILED, *SIGNALS]
