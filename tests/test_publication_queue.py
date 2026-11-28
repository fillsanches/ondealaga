import sys
from contextlib import nullcontext
from unittest.mock import Mock

import pytest

from app import publication_queue
from app.domain.editorial_review import ReviewOutcome


@pytest.mark.parametrize(
    ("answer", "publishes"), [("", False), ("n", False), ("sim", True)]
)
def test_publication_requires_explicit_confirmation(
    monkeypatch: pytest.MonkeyPatch, answer: str, publishes: bool
) -> None:
    connection = object()
    engine = Mock()
    engine.connect.side_effect = lambda: nullcontext(connection)
    engine.begin.side_effect = lambda: nullcontext(connection)
    pending = [{"id": 7, "locality": "Test city", "event_type": "flood"}]
    proposal = {"status": "pending", "evidence": [{"source": "Test source"}]}
    decide = Mock(return_value=12)
    monkeypatch.setattr(publication_queue, "database_url", lambda: None)
    monkeypatch.setattr(publication_queue, "create_engine", lambda _: engine)
    monkeypatch.setattr(
        publication_queue, "list_pending_proposals", Mock(return_value=pending)
    )
    monkeypatch.setattr(publication_queue, "get_proposal", Mock(return_value=proposal))
    monkeypatch.setattr(publication_queue, "decide_proposal", decide)
    monkeypatch.setattr(sys, "argv", ["publication_queue", "--reviewer", "reviewer"])
    replies = iter(["7", "Source reviewed.", answer])
    monkeypatch.setattr("builtins.input", lambda _: next(replies))

    publication_queue.main()

    if publishes:
        engine.begin.assert_called_once_with()
        assert decide.call_args.args[1:] == (7, ReviewOutcome.APPROVE)
        assert decide.call_args.kwargs == {
            "reviewer": "reviewer",
            "reason": "Source reviewed.",
        }
    else:
        engine.begin.assert_not_called()
        decide.assert_not_called()
