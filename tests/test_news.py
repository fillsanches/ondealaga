import json
import os
from contextlib import nullcontext
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine

from app import public_news
from app.domain.news import NewsDraft
from app.infrastructure.database import database_url
from app.infrastructure.news import publish_article
from app.main import app
from app.publish_news import read_draft


def draft_data() -> dict:
    return {
        "title": "Test article",
        "source": "Test publisher",
        "date": "2026-11-28",
        "url": "https://example.org/news/test-article",
        "country": "BR",
        "state": "BR-SP",
        "city": "Test city",
        "mode": "summary",
        "body": "First paragraph.\r\n\r\nSecond paragraph.",
    }


def test_full_text_requires_recorded_permission() -> None:
    data = {**draft_data(), "mode": "full"}
    with pytest.raises(ValidationError, match="autorização"):
        NewsDraft.model_validate(data)

    draft = NewsDraft.model_validate({**data, "rights": "Written permission"})
    assert draft.body == "First paragraph.\n\nSecond paragraph."
    assert draft.state == "SP"


def test_extracts_editorial_paragraphs_without_source_ads() -> None:
    data = draft_data()
    del data["body"]
    data["article_html"] = (
        "<h2>Heading</h2><p>First <strong>paragraph</strong>.</p>"
        '<div class="ad-slot"><div><p>Ad copy</p></div></div>'
        "<aside><p>Related item</p></aside><p>Second paragraph.</p>"
    )
    assert read_draft(data).body == "Heading\n\nFirst paragraph.\n\nSecond paragraph."


@pytest.mark.skipif(
    os.getenv("POSTGRES_HOST") != "checks-db",
    reason="Run with the isolated Compose checks database.",
)
def test_news_publication_is_repeatable_and_scoped(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    engine = create_engine(database_url())
    draft = NewsDraft.model_validate(draft_data())
    article = draft.model_dump(mode="json", exclude={"image_candidates", "stock_query"})
    try:
        with engine.connect() as connection:
            payload = {**article, "slug": draft.slug, "article": json.dumps(article)}
            publish_article(connection, payload)
            publish_article(connection, payload)
            adapter = SimpleNamespace(connect=lambda: nullcontext(connection))
            monkeypatch.setattr(public_news, "public_engine", lambda: adapter)
            with TestClient(app) as client:
                scope = {"state": "BR-SP", "city": "test city"}
                items = client.get("/api/news", params=scope).json()
                assert [item["slug"] for item in items] == [draft.slug]
                assert "body" not in items[0]
                assert client.get("/api/news").json() == []
                edition = client.get("/api/news", params={"all_regions": True}).json()
                assert [item["slug"] for item in edition] == [draft.slug]
                assert "body" not in edition[0]
                detail = client.get(f"/api/news/{draft.slug}").json()
                assert detail["body"] == draft.body
                assert "rights" not in detail
    finally:
        engine.dispose()
