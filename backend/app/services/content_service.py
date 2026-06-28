import re
import uuid
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.enums.media import ArticleStatus, MediaKind
from app.models.content import Article, ArticleMedia
from app.models.media_asset import MediaAsset
from app.schemas.content import (
    ArticleCreateRequest,
    ArticleDetailResponse,
    ArticleListResponse,
    ArticleSummaryResponse,
    ArticleUpdateRequest,
    MediaAssetResponse,
)


# ── helpers ───────────────────────────────────────────────────────────────────

def _slugify(title: str) -> str:
    slug = title.lower()
    slug = re.sub(r"[^\w\s-]", "", slug)
    slug = re.sub(r"[\s_-]+", "-", slug)
    slug = slug.strip("-")
    return slug[:100] or "article"


_LOAD_OPTIONS = [
    selectinload(Article.author),
    selectinload(Article.cover),
    selectinload(Article.video),
    selectinload(Article.gallery).selectinload(ArticleMedia.asset),
]


def _to_summary(article: Article) -> ArticleSummaryResponse:
    return ArticleSummaryResponse(
        id=article.id,
        title=article.title,
        slug=article.slug,
        summary=article.summary,
        status=article.status,
        published_at=article.published_at,
        created_at=article.created_at,
        updated_at=article.updated_at,
        author_name=article.author.full_name,
        cover_stored_name=article.cover.stored_name if article.cover else None,
    )


def _to_detail(article: Article) -> ArticleDetailResponse:
    gallery = [am.asset.stored_name for am in article.gallery if am.asset]
    return ArticleDetailResponse(
        id=article.id,
        title=article.title,
        slug=article.slug,
        summary=article.summary,
        status=article.status,
        published_at=article.published_at,
        created_at=article.created_at,
        updated_at=article.updated_at,
        author_name=article.author.full_name,
        cover_stored_name=article.cover.stored_name if article.cover else None,
        body=article.body,
        video_url=article.video_url,
        video_stored_name=article.video.stored_name if article.video else None,
        gallery_stored_names=gallery,
    )


async def _fetch_by_id(article_id: UUID, db: AsyncSession) -> Article:
    result = await db.execute(
        select(Article).options(*_LOAD_OPTIONS).where(Article.id == article_id)
    )
    article = result.scalar_one_or_none()
    if not article:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Article not found")
    return article


# ── public / customer ─────────────────────────────────────────────────────────

async def list_articles(
    db: AsyncSession,
    skip: int = 0,
    limit: int = 20,
    is_admin: bool = False,
) -> ArticleListResponse:
    count_q = select(func.count(Article.id))
    list_q = select(Article).options(*_LOAD_OPTIONS)

    if not is_admin:
        count_q = count_q.where(Article.status == ArticleStatus.PUBLISHED)
        list_q = list_q.where(Article.status == ArticleStatus.PUBLISHED)

    list_q = list_q.order_by(
        Article.published_at.desc().nullslast(),
        Article.created_at.desc(),
    )

    total = (await db.execute(count_q)).scalar_one()
    articles = (await db.execute(list_q.offset(skip).limit(limit))).scalars().all()

    return ArticleListResponse(
        articles=[_to_summary(a) for a in articles],
        total=total,
        skip=skip,
        limit=limit,
    )


async def get_article_by_slug(
    slug: str,
    db: AsyncSession,
    is_admin: bool = False,
) -> ArticleDetailResponse:
    q = select(Article).options(*_LOAD_OPTIONS).where(Article.slug == slug)
    if not is_admin:
        q = q.where(Article.status == ArticleStatus.PUBLISHED)

    article = (await db.execute(q)).scalar_one_or_none()
    if not article:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Article not found")
    return _to_detail(article)


# ── admin CRUD ────────────────────────────────────────────────────────────────

async def create_article(
    data: ArticleCreateRequest,
    author_id: UUID,
    db: AsyncSession,
) -> ArticleDetailResponse:
    base_slug = _slugify(data.title)
    existing = (
        await db.execute(select(Article).where(Article.slug == base_slug))
    ).scalar_one_or_none()
    slug = f"{base_slug}-{uuid.uuid4().hex[:6]}" if existing else base_slug

    published_at = datetime.now(timezone.utc) if data.status == ArticleStatus.PUBLISHED else None

    article = Article(
        title=data.title,
        slug=slug,
        summary=data.summary,
        body=data.body,
        status=data.status,
        author_id=author_id,
        cover_media_id=data.cover_media_id,
        video_media_id=data.video_media_id,
        video_url=data.video_url or None,
        published_at=published_at,
    )
    db.add(article)
    await db.commit()
    return _to_detail(await _fetch_by_id(article.id, db))


async def update_article(
    article_id: UUID,
    data: ArticleUpdateRequest,
    db: AsyncSession,
) -> ArticleDetailResponse:
    article = await _fetch_by_id(article_id, db)
    updates = data.model_dump(exclude_unset=True)

    if "title" in updates:
        article.title = updates["title"]
    if "summary" in updates:
        article.summary = updates["summary"] or None
    if "body" in updates:
        article.body = updates["body"]
    if "video_url" in updates:
        article.video_url = updates["video_url"] or None
    if "cover_media_id" in updates:
        article.cover_media_id = updates["cover_media_id"]
    if "video_media_id" in updates:
        article.video_media_id = updates["video_media_id"]
    if "status" in updates:
        new_status = updates["status"]
        if new_status == ArticleStatus.PUBLISHED and article.status != ArticleStatus.PUBLISHED:
            article.published_at = datetime.now(timezone.utc)
        article.status = new_status

    await db.commit()
    return _to_detail(await _fetch_by_id(article_id, db))


async def delete_article(article_id: UUID, db: AsyncSession) -> None:
    article = await _fetch_by_id(article_id, db)
    await db.delete(article)
    await db.commit()


# ── media upload ──────────────────────────────────────────────────────────────

async def save_media_asset(
    *,
    stored_name: str,
    file_path: str,
    content_type: str,
    size_bytes: int,
    original_name: str,
    owner_id: UUID,
    db: AsyncSession,
) -> MediaAssetResponse:
    kind = MediaKind.VIDEO if content_type.startswith("video/") else MediaKind.IMAGE
    asset = MediaAsset(
        owner_id=owner_id,
        kind=kind,
        content_type=content_type,
        original_name=original_name,
        stored_name=stored_name,
        file_path=file_path,
        size_bytes=size_bytes,
    )
    db.add(asset)
    await db.commit()
    await db.refresh(asset)
    return MediaAssetResponse.model_validate(asset)
