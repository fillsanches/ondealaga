import argparse
import json
import os
import sys

from sqlalchemy import create_engine

from app.domain.news import NewsDraft, NewsImage
from app.infrastructure.database import database_url
from app.infrastructure.news import publish_article
from app.infrastructure.news_html import extract_article_text
from app.infrastructure.news_images import choose_image, search_stock


def read_draft(record: object) -> NewsDraft:
    if not isinstance(record, dict) or "article_html" not in record:
        return NewsDraft.model_validate(record)
    fields = dict(record)
    html = fields.pop("article_html")
    if "body" in fields or not isinstance(html, str) or len(html) > 500_000:
        raise ValueError(
            "Informe apenas um trecho HTML do artigo de até 500 mil caracteres."
        )
    fields["body"] = extract_article_text(html)
    return NewsDraft.model_validate(fields)


def suggest_image(
    title: str, candidates: list[NewsImage], model: str | None
) -> NewsImage | None:
    if not candidates:
        return None
    if model:
        return choose_image(title, candidates, os.environ["GEMINI_API_KEY"], model)
    return candidates[0]


def prepare(draft: NewsDraft, gemini_model: str | None) -> None:
    if draft.image is not None:
        return
    draft.image = suggest_image(draft.title, draft.image_candidates, gemini_model)
    stock_key = os.environ.get("PEXELS_API_KEY")
    if draft.image is None and stock_key:
        candidates = search_stock(draft.stock_query or "urban flooding", stock_key)
        draft.image = suggest_image(draft.title, candidates, gemini_model)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Preparar ou publicar notícias revisadas."
    )
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--prepare", action="store_true")
    action.add_argument("--publish", action="store_true")
    parser.add_argument("--gemini-model")
    args = parser.parse_args()
    if args.publish and args.gemini_model:
        parser.error("Use IA na preparação e revise a saída antes de publicar.")

    try:
        records = json.load(sys.stdin.buffer)
        if not isinstance(records, list) or not records:
            raise ValueError("Envie uma lista JSON com ao menos uma matéria.")
        drafts = [read_draft(record) for record in records]
        if args.prepare:
            for draft in drafts:
                prepare(draft, args.gemini_model)
            print(json.dumps([draft.model_dump(mode="json") for draft in drafts]))
            return
        engine = create_engine(database_url())
        with engine.begin() as connection:
            for draft in drafts:
                article = draft.model_dump(
                    mode="json", exclude={"image_candidates", "stock_query"}
                )
                publish_article(
                    connection,
                    {**article, "slug": draft.slug, "article": json.dumps(article)},
                )
        print(f"Matérias publicadas: {len(drafts)}.")
    except (IndexError, KeyError, OSError, ValueError) as error:
        parser.exit(1, f"Falha no lote: {error}\n")


if __name__ == "__main__":
    main()
