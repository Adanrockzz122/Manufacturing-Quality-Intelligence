"""The assistant quotes the product's own results, and never explains a failure."""

import pytest
from fastapi.testclient import TestClient

from mqi.api.assistant import NEVER_SAYS

QUESTIONS = [
    "What changed before the rise in late September?",
    "Why did failures go up?",
    "What caused part 700 to fail?",
    "Explain the failures in August",
    "Tell me about S060",
    "Is S001 the root of the problem?",
    "How good is the model?",
    "When did the failure rate change?",
    "What happened on 4 September?",
    "Anything unusual?",
]


@pytest.mark.database
@pytest.mark.parametrize("question", QUESTIONS)
def test_no_answer_explains_a_failure(client: TestClient, question: str) -> None:
    found = client.post("/api/ask", json={"question": question})
    assert found.status_code == 200
    body = found.json()
    said = " ".join(body["answer"]).lower()
    refusal = "this product does not say why a part failed"
    assert not any(word in said.replace(refusal, "") for word in NEVER_SAYS)
    for receipt in body["receipts"]:
        assert receipt["source"].startswith("/api/")
        assert receipt["view"].startswith("/")


@pytest.mark.database
def test_why_is_answered_with_what_the_records_cannot_say(client: TestClient) -> None:
    body = client.post("/api/ask", json={"question": "Why did failures rise?"}).json()
    assert body["kind"] == "why"
    assert body["receipts"] == []


@pytest.mark.database
def test_a_signal_is_described_with_its_receipts(client: TestClient) -> None:
    body = client.post("/api/ask", json={"question": "tell me about s060"}).json()
    assert body["kind"] == "signal"
    assert all(r["view"] == "/signals?signal=S060#signal" for r in body["receipts"])


@pytest.mark.database
@pytest.mark.parametrize(
    "subject", ["model", "change-dating", "events", "failure-monitor", "whole-process"]
)
def test_every_dossier_lists_its_gaps_first(client: TestClient, subject: str) -> None:
    body = client.get(f"/api/dossier/{subject}").json()
    assert body["gaps"][-1].startswith("Not reviewed by anyone qualified")
    assert body["standard"].startswith("None.")
    assert body["sections"][0]["heading"] == "Purpose"


@pytest.mark.database
def test_the_landscape_and_its_shuffled_twin(client: TestClient) -> None:
    plain = client.get("/api/landscape?bins=20").json()
    shuffled = client.get("/api/landscape?bins=20&shuffled=true").json()
    assert len(plain["cells"]) == len(plain["signals"])
    assert len(plain["cells"][0]) == 20
    assert shuffled["dates"] == []
    assert len(shuffled["cells"][0]) == 20
