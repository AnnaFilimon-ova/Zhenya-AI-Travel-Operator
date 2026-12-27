import os
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from app.api.auth import current_user
from app.api.cart_routes import router as cart_router
from app.api.nearby_routes import router as nearby_router
from app.api.settings_routes import router as settings_router
from app.db import SessionLocal
from app.models import User, UserPreferences

# Собранный фронт (React + Vite): index.html, assets/ и static/ (шрифты, картинки).
# В контейнере это /srv/frontend/dist, локально <репозиторий>/frontend/dist.
# Путь можно переопределить переменной окружения FRONTEND_DIST.
DIST_DIR = Path(
    os.getenv("FRONTEND_DIST")
    or Path(__file__).resolve().parents[3] / "frontend" / "dist"
)

# Ключи должны совпадать с frontend/src/constants.ts
# "urbex" оставлен для уже сохранённых профилей, во фронте он заменён на "gothic".
TRAVEL_TYPES = {
    "beach", "city", "nature", "culture", "active", "relax",
    "gastro", "nightlife", "gothic", "urbex", "aesthetic", "music", "shopping",
}
FOOD_PREFS = {"vegan", "vegetarian", "meat", "fish", "seafood", "halal"}

app = FastAPI(title="Zhenya API")
app.include_router(cart_router)
app.include_router(nearby_router)
app.include_router(settings_router)


@app.middleware("http")
async def webapp_cache_headers(request: Request, call_next):
    """Страница и статика всегда сверяются с сервером, чтобы не залипал старый интерфейс.

    Файлы из /assets имеют хеш в имени (index-AbC123.js), поэтому их можно кешировать надолго.
    """
    response = await call_next(request)
    path = request.url.path
    if path == "/" or path.startswith("/static"):
        response.headers["Cache-Control"] = "no-cache"
    elif path.startswith("/assets/") and response.status_code == 200:
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    return response


class ProfileIn(BaseModel):
    display_name: str = Field(default="", max_length=50)
    gender: Literal["", "female", "male", "other"] = ""
    occupation: Literal[
        "", "schoolchild", "student", "working", "freelancer", "entrepreneur", "retired", "other"
    ] = ""
    home_city: str | None = Field(default=None, max_length=60)
    with_pets: bool = False
    accessible: bool = False
    travel_types: list[str] = Field(default_factory=list, max_length=20)
    food_prefs: list[str] = Field(default_factory=list, max_length=20)
    favorite_places: str = Field(default="", max_length=500)


async def get_or_create_user(session, tg_user: dict) -> User:
    stmt = insert(User).values(
        telegram_id=tg_user["id"],
        username=tg_user.get("username"),
        first_name=tg_user.get("first_name"),
    )
    stmt = stmt.on_conflict_do_nothing(index_elements=[User.telegram_id])
    await session.execute(stmt)
    result = await session.execute(
        select(User).where(User.telegram_id == tg_user["id"])
    )
    return result.scalar_one()


@app.get("/health")
@app.get("/api/health")
async def health() -> dict:
    return {"status": "ok"}


@app.get("/api/me")
async def me(tg_user: dict = Depends(current_user)) -> dict:
    return {"id": tg_user["id"], "first_name": tg_user.get("first_name")}


@app.get("/api/profile")
async def get_profile(tg_user: dict = Depends(current_user)) -> dict:
    async with SessionLocal() as session:
        user = await get_or_create_user(session, tg_user)
        prefs = await session.get(UserPreferences, user.id)
        await session.commit()
        return {
            "display_name": user.display_name or user.first_name or "",
            "gender": user.gender or "",
            "occupation": user.occupation or "",
            "home_city": user.home_city or "",
            "with_pets": prefs.with_pets if prefs else False,
            "accessible": prefs.accessible if prefs else False,
            "travel_types": list(prefs.travel_types or []) if prefs else [],
            "food_prefs": list(prefs.food_prefs or []) if prefs else [],
            "favorite_places": (prefs.favorite_places or "") if prefs else "",
        }


@app.put("/api/profile")
async def save_profile(
    body: ProfileIn, tg_user: dict = Depends(current_user)
) -> dict:
    travel_types = sorted({t for t in body.travel_types if t in TRAVEL_TYPES})
    food_prefs = sorted({f for f in body.food_prefs if f in FOOD_PREFS})
    favorite_places = body.favorite_places.strip()

    async with SessionLocal() as session:
        user = await get_or_create_user(session, tg_user)
        user.display_name = body.display_name.strip() or None
        user.gender = body.gender or None
        user.occupation = body.occupation or None
        if body.home_city is not None:
            user.home_city = body.home_city.strip() or None

        stmt = insert(UserPreferences).values(
            user_id=user.id,
            with_pets=body.with_pets,
            accessible=body.accessible,
            travel_types=travel_types,
            food_prefs=food_prefs,
            favorite_places=favorite_places or None,
        )
        stmt = stmt.on_conflict_do_update(
            index_elements=[UserPreferences.user_id],
            set_={
                "with_pets": stmt.excluded.with_pets,
                "accessible": stmt.excluded.accessible,
                "travel_types": stmt.excluded.travel_types,
                "food_prefs": stmt.excluded.food_prefs,
                "favorite_places": stmt.excluded.favorite_places,
                "updated_at": func.now(),
            },
        )
        await session.execute(stmt)
        await session.commit()
    return {"ok": True}


# ---- фронтенд: должен идти ПОСЛЕ всех /api-маршрутов ----


@app.get("/")
async def index() -> FileResponse:
    page = DIST_DIR / "index.html"
    if not page.is_file():
        raise HTTPException(
            status_code=404,
            detail="Фронтенд не собран: выполни `npm run build` в папке frontend.",
        )
    return FileResponse(page)


# Папки монтируем только если они есть, чтобы API и тесты запускались и без собранного фронта.
for _prefix in ("assets", "static"):
    _folder = DIST_DIR / _prefix
    if _folder.is_dir():
        app.mount(f"/{_prefix}", StaticFiles(directory=_folder), name=_prefix)
