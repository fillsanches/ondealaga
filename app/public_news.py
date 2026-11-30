from typing import Annotated

from fastapi import APIRouter, HTTPException, Query

from app.infrastructure.database import public_engine
from app.infrastructure.news import get_article, list_articles

router = APIRouter(prefix="/api/news", tags=["news"])


@router.get("")
def get_news(
    country: Annotated[str, Query(pattern=r"^[A-Z]{2}$")] = "BR",
    state: Annotated[str | None, Query(max_length=32)] = None,
    city: Annotated[str | None, Query(max_length=160)] = None,
    all_regions: bool = False,
) -> list[dict]:
    if state is not None:
        state = state.removeprefix(f"{country}-")
    with public_engine().connect() as connection:
        return list_articles(connection, country, state, city, all_regions=all_regions)


@router.get("/{slug}")
def get_news_article(slug: str) -> dict:
    with public_engine().connect() as connection:
        article = get_article(connection, slug)
    if article is None:
        raise HTTPException(status_code=404, detail="Notícia não encontrada.")
    return article
