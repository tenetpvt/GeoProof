"""Lightweight thread-safe in-memory rate limiter (per-IP window + global daily cap)."""
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timezone

from fastapi import HTTPException, Request

_lock = threading.Lock()
_ip_hits: dict[str, deque[float]] = defaultdict(deque)
_daily_counts: dict[str, tuple[str, int]] = {}


def enforce_rate_limit(
    request: Request,
    bucket: str,
    per_minute: int,
    daily_cap: int | None = None,
) -> None:
    """Raise HTTP 429 if client IP exceeds per_minute or bucket exceeds daily_cap."""
    forwarded = request.headers.get("x-forwarded-for", "")
    client_ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "unknown")
    now = time.time()
    cutoff = now - 60.0
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    with _lock:
        if daily_cap is not None:
            saved_day, count = _daily_counts.get(bucket, (today, 0))
            if saved_day != today:
                count = 0
            if count >= daily_cap:
                raise HTTPException(
                    status_code=429,
                    detail="Public daily demo quota reached. Try again tomorrow or sign in as Operator.",
                )

        hits = _ip_hits[f"{bucket}:{client_ip}"]
        while hits and hits[0] < cutoff:
            hits.popleft()
        if len(hits) >= per_minute:
            raise HTTPException(
                status_code=429,
                detail="Too many requests. Please wait a moment and try again.",
            )

        hits.append(now)
        if daily_cap is not None:
            saved_day, count = _daily_counts.get(bucket, (today, 0))
            _daily_counts[bucket] = (today, (count if saved_day == today else 0) + 1)
