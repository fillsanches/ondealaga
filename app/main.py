from fastapi import FastAPI

from app.public_occurrences import router as public_occurrences_router

app = FastAPI(title="Onde Alaga API")
app.include_router(public_occurrences_router)


@app.get("/healthz")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
