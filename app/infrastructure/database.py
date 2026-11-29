import os
from functools import lru_cache

from sqlalchemy import URL, Engine, create_engine


def database_url() -> URL:
    return URL.create(
        "postgresql+psycopg",
        username=os.environ["POSTGRES_USER"],
        password=os.environ["POSTGRES_PASSWORD"],
        host=os.environ["POSTGRES_HOST"],
        database=os.environ["POSTGRES_DB"],
    )


@lru_cache(maxsize=1)
def public_engine() -> Engine:
    return create_engine(database_url(), isolation_level="REPEATABLE READ")
