from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.dependencies import get_current_user, get_db, require_admin
from app.enums.role import UserRole
from app.models.user import User
from app.schemas.content import (
    ArticleCreateRequest,
    ArticleDetailResponse,
    ArticleListResponse,
    ArticleUpdateRequest,
    MediaAssetResponse,
)
from app.services import content_service
from app.utils.files import save_upload

router = APIRouter()


# ── Media serving (public — stored names are random UUIDs) ───────────────────

@router.get("/media/{stored_name}", include_in_schema=False)
async def serve_media(stored_name: str):
    path = Path(settings.UPLOAD_DIR) / stored_name
    if not path.exists() or not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media not found")
    return FileResponse(path)


# ── Media upload (admin only) ─────────────────────────────────────────────────

@router.post("/media", response_model=MediaAssetResponse, status_code=201)
async def upload_media(
    file: UploadFile = File(...),
    current_user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """FR-CMS-1: Upload an image or video asset. Returns media_id for use in articles."""
    stored_name, file_path, content_type, size_bytes = await save_upload(file, current_user.id)
    return await content_service.save_media_asset(
        stored_name=stored_name,
        file_path=file_path,
        content_type=content_type,
        size_bytes=size_bytes,
        original_name=file.filename or "upload",
        owner_id=current_user.id,
        db=db,
    )


# ── Article list (auth required; admins see drafts) ───────────────────────────

@router.get("", response_model=ArticleListResponse)
async def list_articles(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """FR-CMS-2: List articles. Customers see published only; admins see all."""
    is_admin = current_user.role == UserRole.ADMIN
    return await content_service.list_articles(db, skip=skip, limit=limit, is_admin=is_admin)


# ── Article detail by slug (auth required) ────────────────────────────────────

@router.get("/{slug}", response_model=ArticleDetailResponse)
async def get_article(
    slug: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """FR-CMS-2/3: Get article detail. Customers see published only; admins see drafts too."""
    is_admin = current_user.role == UserRole.ADMIN
    return await content_service.get_article_by_slug(slug, db, is_admin=is_admin)


# ── Article CRUD (admin only) ─────────────────────────────────────────────────

@router.post("", response_model=ArticleDetailResponse, status_code=201)
async def create_article(
    data: ArticleCreateRequest,
    current_user: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """FR-CMS-1/4: Admin creates an article."""
    return await content_service.create_article(data, current_user.id, db)


@router.put("/{article_id}", response_model=ArticleDetailResponse)
async def update_article(
    article_id: UUID,
    data: ArticleUpdateRequest,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """FR-CMS-1/4: Admin updates an article (partial update — only provided fields are changed)."""
    return await content_service.update_article(article_id, data, db)


@router.delete("/{article_id}", status_code=204)
async def delete_article(
    article_id: UUID,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """FR-CMS-1/4: Admin deletes an article and its media references."""
    await content_service.delete_article(article_id, db)
