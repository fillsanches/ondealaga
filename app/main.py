from fastapi import FastAPI

from app.public_news import router as public_news_router
from app.public_occurrences import router as public_occurrences_router

app = FastAPI(title="Onde Alaga API")
app.include_router(public_occurrences_router, prefix="/api")
app.include_router(public_occurrences_router, include_in_schema=False)
app.include_router(public_news_router)


@app.get("/healthz")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
