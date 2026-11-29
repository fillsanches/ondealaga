from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.public_occurrences import router as public_occurrences_router

app = FastAPI(title="Onde Alaga API")
app.include_router(public_occurrences_router)
app.include_router(public_news_router)
web_root = Path(__file__).resolve().parents[1] / "web"
web_build = web_root / "dist"
site = web_build if web_build.is_dir() else web_root
assets = web_build / "assets" if site == web_build else web_root / "src"
app.mount("/assets", StaticFiles(directory=assets), name="assets")


@app.get("/healthz")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/", include_in_schema=False)
@app.get("/demo", include_in_schema=False)
@app.get("/municipios/{locality_id:int}", include_in_schema=False)
def city_site() -> FileResponse:
    return FileResponse(site / "index.html")
