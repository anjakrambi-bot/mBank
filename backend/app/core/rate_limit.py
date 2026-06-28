import redis.asyncio as aioredis
from fastapi import HTTPException, status


async def enforce_rate_limit(
    redis: aioredis.Redis,
    key: str,
    limit: int,
    window_seconds: int,
) -> None:
    """Fixed-window rate limiter backed by Redis INCR/EXPIRE.

    Raises HTTP 429 if the caller has exceeded `limit` requests within
    the current `window_seconds` window.  The key must already include
    the caller identifier (e.g. IP address) so different callers have
    independent counters.
    """
    count = await redis.incr(key)
    if count == 1:
        await redis.expire(key, window_seconds)
    if count > limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many attempts. Please try again later.",
        )
