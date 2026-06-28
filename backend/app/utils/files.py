import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile, status

from app.core.config import settings

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
ALLOWED_VIDEO_TYPES = {"video/mp4", "video/webm", "video/ogg"}
ALLOWED_TYPES = ALLOWED_IMAGE_TYPES | ALLOWED_VIDEO_TYPES

_FORBIDDEN_EXTENSIONS = {".svg", ".html", ".htm", ".js", ".exe", ".sh", ".bat", ".php"}

_SAFE_EXTENSIONS: dict[str, str] = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "video/ogg": ".ogv",
}


async def save_upload(file: UploadFile, owner_id: uuid.UUID) -> tuple[str, str, str, int]:
    """Validate and persist an uploaded media file.

    Returns (stored_name, file_path, content_type, size_bytes).
    Raises HTTPException on invalid type or oversized file.
    """
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported media type '{content_type}'. Allowed: image/jpeg, image/png, image/webp, video/mp4, video/webm.",
        )

    original = file.filename or "upload"
    suffix = Path(original).suffix.lower()
    if suffix in _FORBIDDEN_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="File extension not allowed.",
        )

    ext = _SAFE_EXTENSIONS.get(content_type, suffix or ".bin")
    stored_name = f"{uuid.uuid4().hex}{ext}"

    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)
    dest = upload_dir / stored_name

    content = await file.read()
    if len(content) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds {settings.MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit.",
        )
    if len(content) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty file.")

    dest.write_bytes(content)
    return stored_name, str(dest), content_type, len(content)
