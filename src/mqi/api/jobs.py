"""Long work in a process of its own, one at a time, so that the interface stays quick."""

import os
import subprocess
import sys
import threading
from dataclasses import dataclass
from typing import Any

from mqi.config import Settings

# What can be worked out again in minutes. None of these scores the holdout.
JOBS = {
    "events": (
        "Dated changes and events",
        "Every dated change, the families and the events, from the parts alone. A minute or two.",
    ),
    "links": (
        "Did the differences last?",
        "The eight signals in later parts, with 10,000 shuffles. A few minutes.",
    ),
    "time_only": (
        "The model that knows only the date",
        "Its full validation, with every shuffle. A few minutes.",
    ),
    "logistic_regression": (
        "The logistic regression",
        "Its full validation, with every shuffle. Ten minutes or more.",
    ),
}


@dataclass
class Job:
    state: str = "idle"
    detail: str = ""


class Jobs:
    """Remembers how each job went until the product restarts."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.jobs = {name: Job() for name in JOBS}
        self.lock = threading.Lock()
        self.turn = threading.Lock()
        self.process: subprocess.Popen[str] | None = None

    def overview(self) -> list[dict[str, Any]]:
        with self.lock:
            return [
                {"name": n, "title": JOBS[n][0], "about": JOBS[n][1], **vars(job)}
                for n, job in self.jobs.items()
            ]

    def start(self, name: str) -> None:
        """Does nothing if it is already waiting or running."""
        with self.lock:
            if self.jobs[name].state in ("waiting", "running"):
                return
            self.jobs[name] = Job("waiting", "It starts as soon as no other one is running.")
        threading.Thread(target=self._run, args=(name,), daemon=True).start()

    def _set(self, name: str, state: str, detail: str) -> None:
        with self.lock:
            self.jobs[name] = Job(state, detail)

    def _run(self, name: str) -> None:
        with self.turn:
            self._set(name, "running", "Working it out again.")
            env = os.environ | {
                "MQI_DATA_DIR": str(self.settings.data_dir),
                "MQI_ARTIFACTS_DIR": str(self.settings.artifacts_dir),
            }
            try:
                self.process = subprocess.Popen(
                    [sys.executable, "-m", "mqi.start.reproduce", name],
                    stdout=subprocess.PIPE,
                    stderr=subprocess.DEVNULL,
                    text=True,
                    encoding="utf-8",
                    env=env,
                )
                output, _ = self.process.communicate()
            except OSError as error:
                self._set(name, "failed", f"It could not be started: {error}")
                return
            last = (output.strip().splitlines() or ["It stopped without saying why."])[-1]
            state = {0: "matches", 1: "differs"}.get(self.process.returncode, "failed")
            self._set(name, state, last[:300])

    def close(self) -> None:
        if self.process is not None and self.process.poll() is None:
            self.process.terminate()
