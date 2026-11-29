from sqlalchemy import Connection, text


def publish_article(connection: Connection, article: dict) -> None:
    connection.execute(
        text(
            """
            INSERT INTO news_articles
                (slug, original_url, published_on, country_code, subdivision_code,
                 city, article)
            VALUES
                (:slug, :url, CAST(:date AS date), :country, :state, :city,
                 CAST(:article AS jsonb))
            ON CONFLICT (original_url) DO UPDATE SET
                published_on = EXCLUDED.published_on,
                country_code = EXCLUDED.country_code,
                subdivision_code = EXCLUDED.subdivision_code,
                city = EXCLUDED.city,
                article = EXCLUDED.article
            """
        ),
        article,
    )


def list_articles(
    connection: Connection, country: str, state: str | None, city: str | None
) -> list[dict]:
    articles = connection.execute(
        text(
            """
            SELECT (article - 'body' - 'rights' #- '{image,rights}')
                || jsonb_build_object('slug', slug) AS summary
            FROM news_articles
            WHERE country_code = :country
              AND (subdivision_code IS NULL OR subdivision_code = :state)
              AND (city IS NULL OR lower(city) = lower(:city))
            ORDER BY city IS NULL, subdivision_code IS NULL, published_on DESC, slug
            LIMIT 6
            """
        ),
        {"country": country, "state": state, "city": city},
    )
    return list(articles.scalars())


def get_article(connection: Connection, slug: str) -> dict | None:
    return connection.execute(
        text(
            """
            SELECT article - 'rights' #- '{image,rights}'
            FROM news_articles WHERE slug = :slug
            """
        ),
        {"slug": slug},
    ).scalar_one_or_none()
