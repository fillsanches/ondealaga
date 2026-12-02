from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.auth import configure_auth
from app.auth import router as auth_router
from app.community_reports import router as community_router
from app.editorial import router as editorial_router
from app.public_news import router as public_news_router
from app.public_occurrences import configured_search_countries
from app.public_occurrences import router as public_occurrences_router


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    configured_search_countries()
    yield


app = FastAPI(title="Onde Alaga API", lifespan=lifespan)
app.include_router(public_occurrences_router, prefix="/api")
app.include_router(public_occurrences_router, include_in_schema=False)
app.include_router(public_news_router)
app.include_router(auth_router)
app.include_router(editorial_router)
app.include_router(community_router)
configure_auth(app)


@app.get("/healthz")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
