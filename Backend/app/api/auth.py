import hashlib
import hmac
import json
import time
from urllib.parse import parse_qsl

from fastapi import Header, HTTPException

from app.config import settings

MAX_AGE_SECONDS = 24 * 3600


def validate_init_data(init_data: str) -> dict:
    if not settings.bot_token:
        raise ValueError("bot token not configured")
    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    received_hash = pairs.pop("hash", None)
    if not received_hash:
        raise ValueError("no hash")

    check_string = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret = hmac.new(b"WebAppData", settings.bot_token.encode(), hashlib.sha256).digest()
    calculated = hmac.new(secret, check_string.encode(), hashlib.sha256).hexdigest()

    if not hmac.compare_digest(calculated, received_hash):
        raise ValueError("bad signature")
    age = time.time() - int(pairs.get("auth_date", "0"))
    if age > MAX_AGE_SECONDS or age < -300:
        raise ValueError("expired or invalid auth date")
    user = json.loads(pairs["user"])
    if not isinstance(user, dict) or type(user.get("id")) is not int or user["id"] <= 0:
        raise ValueError("invalid user")
    return user


async def current_user(authorization: str = Header(default="")) -> dict:
    if settings.dev_user_id is not None and authorization.strip() in ("", "tma"):
        return {"id": settings.dev_user_id, "first_name": "Dev"}

    if not authorization.startswith("tma "):
        raise HTTPException(status_code=401, detail="Unauthorized")
    try:
        return validate_init_data(authorization[4:])
    except (ValueError, KeyError):
        raise HTTPException(status_code=401, detail="Unauthorized")
