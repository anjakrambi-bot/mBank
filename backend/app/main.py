from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.routers import auth
from app.routers.accounts import admin_router as accounts_admin_router
from app.routers.accounts import router as accounts_router
from app.routers.admin import router as admin_router
from app.routers.cards import account_cards_router, router as cards_router
from app.routers.content import router as content_router
from app.routers.transactions import admin_router as transactions_admin_router
from app.routers.transactions import router as transactions_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(title="mBank API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(accounts_router, prefix="/api/accounts", tags=["accounts"])
app.include_router(account_cards_router, prefix="/api/accounts", tags=["cards"])
app.include_router(cards_router, prefix="/api/cards", tags=["cards"])
app.include_router(transactions_router, prefix="/api/transactions", tags=["transactions"])
app.include_router(accounts_admin_router, prefix="/api/admin", tags=["admin"])
app.include_router(transactions_admin_router, prefix="/api/admin", tags=["admin"])
app.include_router(admin_router, prefix="/api/admin", tags=["admin"])
app.include_router(content_router, prefix="/api/content", tags=["content"])
