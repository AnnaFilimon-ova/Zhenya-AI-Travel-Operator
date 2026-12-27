import asyncio
import logging
import os
from contextlib import suppress

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.types import MenuButtonWebApp, WebAppInfo

from app.bot.cloudflare import watch_tunnel
from app.bot.handlers import cart, chat, menu, start
from app.bot.middlewares import ThrottlingMiddleware
from app.config import settings

log = logging.getLogger(__name__)


async def main() -> None:
    logging.basicConfig(level=logging.INFO)

    if not settings.bot_token:
        log.warning("BOT_TOKEN не задан: Telegram-бот отключён. Веб-версия работает без него.")
        return

    bot = Bot(
        token=settings.bot_token,
        default=DefaultBotProperties(parse_mode=ParseMode.HTML),
    )
    dp = Dispatcher()
    dp.message.middleware(ThrottlingMiddleware(delay=5))
    dp.include_router(menu.router)
    dp.include_router(start.router)
    dp.include_router(cart.router)
    dp.include_router(chat.router)

    # In Docker the URL is discovered from cloudflared; for direct local
    # execution the manually configured WEBAPP_URL still works.
    metrics_url = os.getenv("CLOUDFLARED_METRICS_URL", "").strip()
    watcher = None

    async def publish(url: str) -> None:
        result = await bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(
                text="Открыть Женю",
                web_app=WebAppInfo(url=url),
            )
        )
        if not result:
            raise RuntimeError("Telegram did not accept the menu button")
        # /app uses the same current URL as the default menu button.
        settings.webapp_url = url

    try:
        await bot.delete_webhook(drop_pending_updates=True)
        if metrics_url:
            settings.webapp_url = ""
            watcher = asyncio.create_task(watch_tunnel(metrics_url, publish))
        elif settings.webapp_url.startswith("https://"):
            await publish(settings.webapp_url)
        else:
            log.warning("WEBAPP_URL не https: кнопка мини-аппа в Telegram не создаётся.")
        await dp.start_polling(bot, close_bot_session=False)
    finally:
        if watcher is not None:
            watcher.cancel()
            with suppress(asyncio.CancelledError):
                await watcher
        await bot.session.close()


if __name__ == "__main__":
    asyncio.run(main())
