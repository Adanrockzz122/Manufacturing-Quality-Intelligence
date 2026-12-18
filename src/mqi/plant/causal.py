"""Causal readiness: what would be needed to support a suspected cause.

The diagram is a person's assumptions, never a finding. From it this works out which other
paths could produce the same link, what would have to be recorded to block them (the back-door
criterion), what must not be adjusted for, and whether a trial is the only way to answer.
"""

import itertools
from typing import Any

Edge = tuple[str, str]


class DiagramError(ValueError):
    """The diagram cannot be used as drawn."""


def _children(edges: list[Edge]) -> dict[str, set[str]]:
    found: dict[str, set[str]] = {}
    for a, b in edges:
        found.setdefault(a, set()).add(b)
        found.setdefault(b, set())
    return found


def descendants(edges: list[Edge], node: str) -> set[str]:
    children, seen, todo = _children(edges), set(), [node]
    while todo:
        for child in children.get(todo.pop(), ()):
            if child not in seen:
                seen.add(child)
                todo.append(child)
    return seen


def _acyclic(edges: list[Edge]) -> bool:
    return not any(node in descendants(edges, node) for node in _children(edges))


def _paths(edges: list[Edge], start: str, end: str) -> list[list[str]]:
    """Every path between two nodes, ignoring the direction of the arrows."""
    neighbours: dict[str, set[str]] = {}
    for a, b in edges:
        neighbours.setdefault(a, set()).add(b)
        neighbours.setdefault(b, set()).add(a)
    found, todo = [], [[start]]
    while todo:
        path = todo.pop()
        for nxt in neighbours.get(path[-1], ()):
            if nxt == end:
                found.append([*path, nxt])
            elif nxt not in path:
                todo.append([*path, nxt])
    return found


def _blocked(edges: list[Edge], path: list[str], given: set[str]) -> bool:
    """Whether a path is blocked by adjusting for `given` (d-separation)."""
    arrows = set(edges)
    for left, middle, right in zip(path, path[1:], path[2:], strict=False):
        collider = (left, middle) in arrows and (right, middle) in arrows
        if collider:
            if middle not in given and not (descendants(edges, middle) & given):
                return True
        elif middle in given:
            return True
    return False


def readiness(edges: list[Edge], cause: str, effect: str, recorded: set[str]) -> dict[str, Any]:
    """Rival paths, a set to adjust for, and whether the data drawn could ever answer."""
    nodes = set(_children(edges))
    if cause not in nodes or effect not in nodes:
        raise DiagramError("The suspected cause and the effect must both be in the diagram.")
    if not _acyclic(edges):
        raise DiagramError("The diagram goes round in a circle, so it cannot be read.")
    if (cause, effect) not in set(edges) and effect not in descendants(edges, cause):
        raise DiagramError("The diagram has no arrow path from the cause to the effect.")
    after = descendants(edges, cause)
    backdoor = [p for p in _paths(edges, cause, effect) if (p[1], cause) in set(edges)]
    # The smallest set of recorded, non-descendant nodes that blocks every back-door path.
    allowed = sorted((nodes - after - {cause, effect}) & recorded)
    adjust: list[str] | None = None
    for size in range(len(allowed) + 1):
        for subset in itertools.combinations(allowed, size):
            if all(_blocked(edges, p, set(subset)) for p in backdoor):
                adjust = list(subset)
                break
        if adjust is not None:
            break
    colliders = sorted(
        n for n in nodes - {cause, effect}
        if sum((a, n) in set(edges) for a in nodes) >= 2 and n not in after
    )  # fmt: skip
    unrecorded = sorted({n for p in backdoor for n in p[1:-1]} - recorded)
    rivals = [
        "Something else that changed at the same time, such as a material batch or the season, "
        "can produce the same link. In SECOM, many signals moved together on the same dates.",
        "The effect may act on the cause: a failing part may be handled or measured differently.",
        "Which parts were recorded at all may depend on both.",
    ]
    return {
        "assumptions": True,
        "backdoor_paths": [" — ".join(p) for p in backdoor],
        "adjust_for": adjust,
        "do_not_adjust_for": sorted(set(colliders) | (after - {effect})),
        "must_record": unrecorded if adjust is None else [],
        "answerable_from_records": adjust is not None,
        "verdict": (
            "If the diagram is right, recording and adjusting for the listed conditions could "
            "answer the question. A trial would still be stronger."
            if adjust is not None
            else "Not from records as they stand: some path cannot be blocked with what is "
            "recorded. Record what is listed, or change the suspected cause on purpose in a trial."
        ),
        "rivals": rivals,
    }
