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
    connection: Connection,
    country: str,
    state: str | None,
    city: str | None,
    *,
    all_regions: bool = False,
) -> list[dict]:
    articles = connection.execute(
        text(
            """
            SELECT (article - 'body' - 'rights' #- '{image,rights}')
                || jsonb_build_object('slug', slug) AS summary
            FROM news_articles
            WHERE country_code = :country
              AND (:all_regions OR (
                  (subdivision_code IS NULL OR subdivision_code = :state)
                  AND (city IS NULL OR lower(city) = lower(:city))
              ))
            ORDER BY (NOT :all_regions AND city IS NULL),
                     (NOT :all_regions AND subdivision_code IS NULL), published_on DESC, slug
            LIMIT :limit
            """
        ),
        {
            "country": country,
            "state": state,
            "city": city,
            "all_regions": all_regions,
            "limit": 30 if all_regions else 6,
        },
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
