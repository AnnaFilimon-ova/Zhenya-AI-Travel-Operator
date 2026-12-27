import logging

from aiogram import Router
from aiogram.exceptions import TelegramAPIError
from aiogram.filters import Command
from aiogram.types import (
    InlineKeyboardButton, InlineKeyboardMarkup, MenuButtonDefault, Message, WebAppInfo,
)

from app.config import settings

router = Router()
log = logging.getLogger(__name__)


@router.message(Command("app"))
async def cmd_app(message: Message) -> None:
    if message.chat.type != "private":
        await message.answer("Открой личный чат с Женей и отправь /app.")
        return
    if not settings.webapp_url.startswith("https://"):
        await message.answer("Мини-приложение пока запускается или HTTPS-адрес ещё не настроен. Попробуйте через несколько секунд.")
        return
    # Remove any per-chat override left over from an older configuration.
    # This chat now follows the global button updated by the tunnel watcher.
    try:
        await message.bot.set_chat_menu_button(
            chat_id=message.chat.id, menu_button=MenuButtonDefault()
        )
    except TelegramAPIError:
        log.warning("Could not reset the chat menu to its default.")
    keyboard = InlineKeyboardMarkup(
        inline_keyboard=[[
            InlineKeyboardButton(
                text="Открыть Женю ✈️",
                web_app=WebAppInfo(url=settings.webapp_url),
            )
        ]]
    )
    await message.answer("Настройки и карта — в мини-приложении:", reply_markup=keyboard)
