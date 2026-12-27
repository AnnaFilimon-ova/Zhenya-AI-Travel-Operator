"""Discover Cloudflare Quick Tunnel URLs and publish changes without restarting the bot."""

import asyncio
import logging
import re
from collections.abc import Awaitable, Callable

import aiohttp

log = logging.getLogger(__name__)
QUICK_HOST = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.trycloudflare\.com", re.I)


def public_url(hostname: object) -> str:
    """Accept only a single Cloudflare Quick Tunnel hostname."""
    if not isinstance(hostname, str):
        return ""
    host = hostname.strip().lower().removeprefix("https://").removesuffix("/")
    return f"https://{host}" if QUICK_HOST.fullmatch(host) else ""


async def discover(session: aiohttp.ClientSession, metrics_url: str) -> str:
    base = metrics_url.rstrip("/")
    async with session.get(base + "/ready", allow_redirects=False) as response:
        if response.status != 200:
            return ""
    async with session.get(base + "/quicktunnel", allow_redirects=False) as response:
        if response.status != 200:
            return ""
        # cloudflared serves JSON with no guaranteed Content-Type header.
        data = await response.json(content_type=None)
    return public_url(data.get("hostname")) if isinstance(data, dict) else ""


async def is_publicly_ready(session: aiohttp.ClientSession, url: str) -> bool:
    async with session.get(url + "/health", allow_redirects=False) as response:
        if response.status != 200:
            return False
        data = await response.json(content_type=None)
        return isinstance(data, dict) and data.get("status") == "ok"


async def watch_tunnel(
    metrics_url: str,
    publish: Callable[[str], Awaitable[None]],
    interval: float = 10,
) -> None:
    """Publish only a reachable, new URL. Retry discovery/API failures."""
    active_url = ""
    last_state = ""
    timeout = aiohttp.ClientTimeout(total=10)
    async with aiohttp.ClientSession(timeout=timeout) as session:
        while True:
            state = "ready"
            try:
                url = await discover(session, metrics_url)
                if not url:
                    state = "waiting"
                elif url != active_url:
                    if await is_publicly_ready(session, url):
                        await publish(url)
                        active_url = url
                        log.info("Telegram menu updated: %s", url)
                    else:
                        state = "waiting"
            except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
                state = "waiting"
            except Exception as exc:
                # A temporary Telegram API error must not terminate bot polling.
                state = f"retry:{type(exc).__name__}"

            if state != last_state:
                if state == "waiting":
                    log.info("Waiting for Cloudflare Quick Tunnel...")
                elif state.startswith("retry:"):
                    log.warning("Tunnel/menu update failed (%s); retrying.", state[6:])
                last_state = state
            await asyncio.sleep(interval)
