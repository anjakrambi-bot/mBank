import uuid
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field

from app.enums.media import ArticleStatus


class MediaAssetResponse(BaseModel):
    id: uuid.UUID
    kind: str
    content_type: str
    original_name: str
    stored_name: str
    size_bytes: int
    created_at: datetime

    model_config = {"from_attributes": True}


class ArticleCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    summary: Optional[str] = Field(None, max_length=1000)
    body: str = Field(min_length=1)
    video_url: Optional[str] = Field(None, max_length=500)
    cover_media_id: Optional[uuid.UUID] = None
    video_media_id: Optional[uuid.UUID] = None
    status: ArticleStatus = ArticleStatus.DRAFT


class ArticleUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=300)
    summary: Optional[str] = Field(None, max_length=1000)
    body: Optional[str] = Field(None, min_length=1)
    video_url: Optional[str] = Field(None, max_length=500)
    cover_media_id: Optional[uuid.UUID] = None
    video_media_id: Optional[uuid.UUID] = None
    status: Optional[ArticleStatus] = None


class ArticleSummaryResponse(BaseModel):
    id: uuid.UUID
    title: str
    slug: str
    summary: Optional[str] = None
    status: ArticleStatus
    published_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    author_name: str
    cover_stored_name: Optional[str] = None


class ArticleDetailResponse(ArticleSummaryResponse):
    body: str
    video_url: Optional[str] = None
    video_stored_name: Optional[str] = None
    gallery_stored_names: list[str] = []


class ArticleListResponse(BaseModel):
    articles: list[ArticleSummaryResponse]
    total: int
    skip: int
    limit: int
