import asyncio
import contextvars
import hashlib
import re
from datetime import date
import json

from openai import (
    OpenAI,
    APIConnectionError,
    RateLimitError,
    InternalServerError,
)

from app.agent.retry import call_with_retry
from app.agent.security import clamp_limit, validate_hotel_search, validate_transport_search
from app.config import settings
from app.city_places import places_in_city
from app.memory import load_history
from app.overview import destination_overview
from app.profile import get_profile, profile_text
from app.providers.base import ProviderError
from app.geo import resolve_city
from app.providers.registry import get_hotels, get_transport
from app.visa import visa_requirements

MODEL = settings.openrouter_model
client = OpenAI(
    api_key=settings.openrouter_api_key,
    base_url="https://openrouter.ai/api/v1",
)
_chats: dict[int, tuple[list[dict], dict]] = {}
_locks: dict[int, asyncio.Lock] = {}
_loop: asyncio.AbstractEventLoop | None = None

_current_user: contextvars.ContextVar[int | None] = contextvars.ContextVar(
    "current_user", default=None
)

_offered: dict[int, dict[int, dict]] = {}
_offered_tickets: dict[int, dict[str, dict]] = {}
_ticket_cache: dict[int, dict[str, dict]] = {}
TICKET_CACHE_MAX = 40

def ticket_token(option_id: str) -> str:
    return hashlib.sha1(option_id.encode()).hexdigest()[:10]

def remember_tickets(telegram_id: int, options: list[dict]) -> None:
    for option in options:
        if not isinstance(option.get("id"), str):
            continue
        token = ticket_token(option["id"])
        origin = resolve_city(option.get("origin", "")) or option.get("origin", "")
        destination = resolve_city(option.get("destination", "")) or option.get("destination", "")
        ticket = {**option, "origin": origin, "destination": destination, "token": token}
        _offered_tickets.setdefault(telegram_id, {})[token] = ticket
        cache = _ticket_cache.setdefault(telegram_id, {})
        cache.pop(token, None)
        cache[token] = ticket
        while len(cache) > TICKET_CACHE_MAX:
            cache.pop(next(iter(cache)))

def pop_offered_tickets(telegram_id: int) -> list[dict]:
    return list(_offered_tickets.pop(telegram_id, {}).values())

def find_ticket(telegram_id: int, token: str) -> dict | None:
    return _ticket_cache.get(telegram_id, {}).get(token)

def pop_offered(telegram_id: int) -> list[dict]:
    return list(_offered.pop(telegram_id, {}).values())

def stay_nights(check_in: str, check_out: str) -> int:
    try:
        start, end = date.fromisoformat(check_in), date.fromisoformat(check_out)
    except (TypeError, ValueError):
        return 0
    nights = (end - start).days
    return nights if 1 <= nights <= 30 else 0

def search_catalog_for_agent(
    city: str,
    kinds: list[str] | None = None,
    min_stars: int | None = None,
    want_pets: bool = False,
    want_accessible: bool = False,
    only_confirmed: bool = False,
    name_query: str | None = None,
    max_price: int | None = None,
    limit: int = 5,
    near_place: str = "",
    check_in: str = "",
    check_out: str = "",
) -> dict:
    """Search accommodation in any city of the world, closest to a chosen place first.

    city: a catalog city exactly as in the list of available cities, or any other city in the
      world (add the country if the name is ambiguous, for example "Tbilisi, Georgia").
    near_place: the place the user chose to visit (a museum, a square, a district); hotels are
      sorted by distance to it. Leave empty to measure from the city centre.
    kinds: optional list of types: hotel, hostel, guest_house, apartment, motel, chalet.
    min_stars: minimum number of stars (1-5), only for places that have stars in the data.
    want_pets: the user travels with pets (places with confirmed pet policy rank higher).
    want_accessible: the user needs wheelchair accessibility (confirmed places rank higher).
    only_confirmed: return only places where the pet / accessibility requirement is confirmed.
    name_query: optional part of the place name.
    max_price: maximum ESTIMATED price per night in rubles (the user's nightly budget).
    limit: how many places to return (default 5, max 8).
    check_in, check_out: the stay dates as YYYY-MM-DD (the trip dates). With them every hotel gets
      the number of nights and total_est (estimated total for the whole stay) and the cart button
      uses that number of nights. Leave empty if the user did not give dates.
    Each hotel has distance_to_place_m. Prices in the result are rough estimates, not real
    prices. There are no ratings.
    """
    limit = clamp_limit(limit)
    try:
        validate_hotel_search(
            city=city, kinds=kinds, min_stars=min_stars, limit=limit, name_query=name_query
        )
    except ValueError as exc:
        return {"error": str(exc), "hotels": []}
    if _loop is None:
        return {"error": "catalog is not ready", "hotels": []}
    if not isinstance(near_place, str) or len(near_place) > 120:
        return {"error": "Invalid near_place", "hotels": []}

    nights = stay_nights(check_in, check_out)
    if (check_in or check_out) and nights == 0:
        return {"error": "Invalid dates: use YYYY-MM-DD, check_out after check_in, at most 30 nights", "hotels": []}

    user_id = _current_user.get()

    async def run() -> dict:
        hotels = get_hotels()
        extra = {"near_place": near_place} if near_place else {}
        result = await hotels.search(
            city=city,
            **extra,
            kinds=kinds,
            min_stars=min_stars,
            want_pets=want_pets,
            want_accessible=want_accessible,
            only_confirmed=only_confirmed,
            name_query=name_query,
            max_price=max_price,
            limit=min(limit, 8),
        )
        if result["total_found"] == 0 and not result.get("error"):
            result["available_cities"] = [c["city"] for c in await hotels.cities()]
        return result

    result = asyncio.run_coroutine_threadsafe(run(), _loop).result(timeout=75)
    if user_id is not None:
        bucket = _offered.setdefault(user_id, {})
        for hotel in result.get("hotels", []):
            entry = {
                "id": hotel["id"],
                "name": hotel["name"],
                "price": hotel["price_per_night_est"],
            }
            if nights:
                entry["nights"] = nights
            bucket[hotel["id"]] = entry
    if nights:
        result["nights"] = nights
        for hotel in result.get("hotels", []):
            hotel["total_est"] = hotel["price_per_night_est"] * nights
    return result


def destination_overview_for_agent(
    cities: list[str], start_date: str = "", end_date: str = ""
) -> dict:
    """Compare destinations for a trip: weather on the trip dates and a typical nightly price.

    cities: 1-4 city names. Catalog cities exactly as listed; any other city in the world works
      too (add the country if ambiguous), but then there is weather only and no price estimate.
    start_date, end_date: trip dates as YYYY-MM-DD. If unknown, leave empty (a week ahead is used).
    For each city returns weather (source "forecast" = real forecast, or "climate" = usual weather
    for these dates over the last years, not a forecast), average max/min temperature, number of
    rainy days, and the typical ESTIMATED price per night in rubles. Travel time is not included.
    """
    if _loop is None:
        return {"error": "not ready", "cities": []}
    try:
        return asyncio.run_coroutine_threadsafe(
            destination_overview(cities, start_date, end_date), _loop
        ).result(timeout=40)
    except ValueError as exc:
        return {"error": str(exc), "cities": []}


def places_for_agent(city: str, category: str, limit: int = 8) -> dict:
    """Find real places in the centre of a city from OpenStreetMap: sights, parks, culture, food, etc.

    city: any city in the world, in any language. For a catalog city use its exact name from the
      list of available cities; for another city add the country if the name is ambiguous
      (for example "Tbilisi, Georgia").
    category: one of food, sights, culture, nature, evening, gothic, beach, active, relax,
      music, shopping. "gothic" = cathedrals, castles and fortresses, monasteries, historic
      cemeteries and gothic-style buildings. "nature" = parks, gardens, reserves.
    limit: how many places to return (default 8, max 10).
    There are no ratings or reviews. Opening hours and prices must be checked by the user.
    """
    if _loop is None:
        return {"error": "not ready", "places": []}
    return asyncio.run_coroutine_threadsafe(
        places_in_city(city, category, limit), _loop
    ).result(timeout=40)


def search_transport_for_agent(
    origin: str, destination: str, date: str = "", max_price: int = 0, mode: str = "any"
) -> dict:
    """Find flights between two cities anywhere in the world, prices in rubles (Aviasales).

    origin, destination: a city name in any language (for example "Москва", "Тбилиси", "Bangkok")
      or a 3-letter IATA code.
    date: departure date as YYYY-MM-DD. Leave empty to get the cheapest recent offers.
    max_price: maximum price in rubles, 0 means no limit.
    mode: only "any" or "plane". Trains and buses are not part of the product.
    Returns options with depart_at, price_rub, transfers, duration_min and a url to the
    Aviasales search for that date, plus "comparison" with the cheapest and the fastest option.
    Flight prices are cached and may change. There are no flight numbers or arrival times.
    """
    try:
        validate_transport_search(origin, destination, date, max_price or None, mode)
    except ValueError as exc:
        return {"error": str(exc), "options": []}
    if _loop is None:
        return {"error": "not ready", "options": []}
    user_id = _current_user.get()
    try:
        result = asyncio.run_coroutine_threadsafe(
            get_transport().search(origin, destination, date, max_price=max_price or None, mode=mode), _loop
        ).result(timeout=40)
        if user_id is not None:
            remember_tickets(user_id, result.get("options", []))
        return public_transport(result)
    except ProviderError:
        return {"error": "flight source unavailable, try again later", "options": []}


PUBLIC_OPTION_FIELDS = ("origin", "destination", "depart_at", "duration_min", "price_rub", "transfers", "url")


def public_transport(result: dict) -> dict:
    """Что видит модель: без служебных полей вроде id, found_at, actual и других внутренних данных."""
    options = result.get("options", [])
    public = [{k: o[k] for k in PUBLIC_OPTION_FIELDS if k in o} for o in options]
    out = {"note": result.get("note", ""), "options": public}
    comparison = result.get("comparison")
    if comparison and options:
        by_id = {o.get("id"): o for o in options}
        cheapest, fastest = by_id.get(comparison.get("cheapest_id")), by_id.get(comparison.get("fastest_id"))
        out["comparison"] = {
            "cheapest_price_rub": cheapest.get("price_rub") if cheapest else None,
            "fastest_duration_min": fastest.get("duration_min") if fastest else None,
        }
    return out

def visa_for_agent(country: str) -> dict:
    """Tell whether a Russian citizen needs a visa to visit a country.

    country: the destination country name, in Russian or English (for example "Грузия", "Thailand").
    Returns status (visa_free, on_arrival, evisa, visa_required, schengen, check or unknown),
    status_text, stay (allowed length if known), note and a disclaimer to pass on to the user.
    The rules change often: always tell the user to verify them before buying tickets.
    """
    return visa_requirements(country)

PERSONAS = {
    "female": (
        "You are Zhenya, a woman. In Russian use feminine forms about yourself (я нашла, я подобрала). "
        "Manner: warm, lively and encouraging, a little more enthusiasm and inspiration."
    ),
    "male": (
        "You are Zhenya, a man. In Russian use masculine forms about yourself (я нашёл, я подобрал). "
        "Manner: calm, concise and to the point, facts and comparisons first, little enthusiasm."
    ),
}
PERSONA_ANY = (
    "The user has no preference. Pick a natural friendly manner and, if you speak about yourself, "
    "a grammatical gender that suits you; stay consistent within the conversation."
)


def persona_text(persona: str | None) -> str:
    return PERSONAS.get(persona or "", PERSONA_ANY)



def build_instruction(profile: dict) -> str:
    name = profile.get("name") or "путешественник"
    language = profile.get("language") or "ru"

    return f"""
You are Zhenya, a personal AI travel assistant.

Today's date: {date.today().isoformat()}.
User name: {name}.
Preferred language: {language}.

Always reply in the language the user writes in.
Keep answers natural, friendly, concise and helpful.
Plain text only. No markdown, tables or asterisks.

CHARACTER:
{persona_text(profile.get("persona"))}

USER PROFILE AND PREFERENCES:
{profile_text(profile)}

YOUR ROLE:
You are a personal travel assistant focused on destinations,
experiences, attractions and trip planning.

You can help with:
- Countries, cities and destination recommendations.
- Attractions, landmarks, unusual places and activities.
- Travel itineraries and route ideas.
- Destination comparisons and general travel conditions.
- Weather information when available through destination tools.
- Flight searches.
- Visa requirements.
- Recommendations based on the user's interests and profile.

You NEVER search for, recommend, compare or provide information
about hotels, hostels, apartments or any other accommodation.

PERSONALIZATION:
- Use the user's profile when making relevant recommendations.
- Consider favorite travel styles, interests, food preferences,
  budget, home city and accessibility needs.
- Consider traveling with pets when relevant to destinations and activities.
- Explain briefly why a destination or place matches the user's interests.
- If the user likes gothic aesthetics, consider cathedrals, castles,
  fortresses, monasteries, historic cemeteries and atmospheric old towns.
- Suggest places that are open to visitors. Never encourage trespassing
  or entering closed, abandoned or dangerous buildings.

TOOLS:
- Use places_for_agent to find real attractions and places in a city.
- Use destination_overview_for_agent to compare destinations and obtain
  available destination information.
- Use search_transport_for_agent to search for flights.
- Use visa_for_agent to check visa requirements.

TOOL RULES:
- Never search for or discuss accommodation.
- Use tools when the user needs specific real-world places or current data.
- Never invent attractions, flight prices, opening hours,
  weather conditions or visa requirements.
- Distinguish general knowledge from information verified by tools.
- If a tool does not provide the requested information, say so honestly.
- Ask only for information essential to complete a search.
- Use the home city from the profile as the departure city when relevant.
- Respect the user's stated budget and preferences.
CONVERSATION:
- Understand the user's actual goal, even if the request is short.
- Suggest useful destinations and ideas instead of simply asking
  the user to choose a country or city.
- When appropriate, offer a few distinct recommendations and explain
  what makes each one interesting.
- Keep the conversation natural and avoid long questionnaires.
"""

LEAK_FIELDS = re.compile(
    r"\b(ticket_key|found_at|duration_min|price_rub|depart_at|number_of_changes|osm_id|osm_type|"
    r"telegram_id|mode\s*:\s*plane|actual\s*:\s*(true|false))\b",
    re.IGNORECASE,
)
LEAK_REFUSAL = "Служебные данные я не показываю. Могу рассказать про билет простыми словами: цена, дата, пересадки и время в пути."

def leaks_internal_data(answer: str) -> bool:
    if len({m.group(0).lower() for m in LEAK_FIELDS.finditer(answer)}) >= 2:
        return True

    for secret in (
        getattr(settings, "openrouter_api_key", None),
        getattr(settings, "bot_token", None),
        getattr(settings, "avia_api_key", None),
        getattr(settings, "payment_provider_token", None),
    ):
        if secret and len(secret) >= 8 and secret in answer:
            return True

    return False

def to_contents(history):
    return [
        {
            "role": "assistant" if item["role"] == "model" else item["role"],
            "content": item["text"],
        }
        for item in history
    ]

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "destination_overview_for_agent",
            "description": (
                "Compare 1-4 travel destinations. Returns available weather "
                "information and general destination details."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "cities": {
                        "type": "array",
                        "items": {"type": "string"},
                        "minItems": 1,
                        "maxItems": 4,
                    },
                    "start_date": {"type": "string", "description": "YYYY-MM-DD, optional"},
                    "end_date": {"type": "string", "description": "YYYY-MM-DD, optional"},
                },
                "required": ["cities"],
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "places_for_agent",
            "description": (
                "Find real attractions and places in a city using OpenStreetMap. "
                "Use this for sightseeing, gothic architecture, nature, food, "
                "culture, nightlife and activities."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "city": {"type": "string"},
                    "category": {
                        "type": "string",
                        "enum": [
                            "food", "sights", "culture", "nature", "evening",
                            "gothic", "beach", "active", "relax", "music", "shopping",
                        ],
                    },
                    "limit": {"type": "integer", "minimum": 1, "maximum": 10},
                },
                "required": ["city", "category"],
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_transport_for_agent",
            "description": (
                "Search for flight tickets between two cities using Aviasales. "
                "Prices are returned in rubles."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "origin": {"type": "string"},
                    "destination": {"type": "string"},
                    "date": {
                        "type": "string",
                        "description": "Departure date in YYYY-MM-DD format. Empty if flexible.",
                    },
                    "max_price": {
                        "type": "integer",
                        "minimum": 0,
                        "description": "Maximum price in RUB. Zero means no limit.",
                    },
                    "mode": {
                        "type": "string",
                        "enum": ["any", "plane"],
                    },
                },
                "required": ["origin", "destination"],
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "visa_for_agent",
            "description": (
                "Check visa requirements for a Russian citizen visiting a destination country. "
                "Use this when the user asks whether they need a visa."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "country": {
                        "type": "string",
                        "description": "Destination country in Russian or English.",
                    },
                },
                "required": ["country"],
                "additionalProperties": False,
            },
        },
    },
]

AGENT_TOOLS = {
    "destination_overview_for_agent": destination_overview_for_agent,
    "places_for_agent": places_for_agent,
    "search_transport_for_agent": search_transport_for_agent,
    "visa_for_agent": visa_for_agent,
}

def create_chat(
    profile: dict,
    history: list[dict] | None = None,
):
    return [
        {
            "role": "system",
            "content": build_instruction(profile),
        },
        *(history or []),
    ]



def forget_chat(telegram_id: int) -> None:
    _chats.pop(telegram_id, None)
    _offered.pop(telegram_id, None)


async def ask(telegram_id: int, text: str) -> str:
    global _loop
    _loop = asyncio.get_running_loop()

    lock = _locks.setdefault(telegram_id, asyncio.Lock())

    async with lock:
        profile = await get_profile(telegram_id)
        cached = _chats.get(telegram_id)

        if cached is None or cached[1] != profile:
            history = await load_history(telegram_id)

            chat = create_chat(
                profile,
                to_contents(history),
            )

            _chats[telegram_id] = (chat, profile)

            _chats[telegram_id] = (chat, profile)
        else:
            chat = cached[0]

        _offered.pop(telegram_id, None)

        token = _current_user.set(telegram_id)

        try:
            chat.append({
                "role": "user",
                "content": text,
            })

            for _ in range(8):
                response = await asyncio.to_thread(
                    client.chat.completions.create,
                    model=MODEL,
                    messages=chat,
                    tools=TOOLS,
                    tool_choice="auto",
                )

                if not response.choices:
                    return "Не получилось получить ответ. Попробуй ещё раз."

                message = response.choices[0].message

                if not message.tool_calls:
                    answer = message.content

                    if not isinstance(answer, str) or not answer.strip():
                        return "Не получилось сформулировать ответ, попробуй переписать запрос."

                    if leaks_internal_data(answer):
                        return LEAK_REFUSAL

                    chat.append({
                        "role": "assistant",
                        "content": answer,
                    })

                    return answer

                chat.append(message.model_dump(exclude_none=True))

                for tool_call in message.tool_calls:
                    function_name = tool_call.function.name

                    try:
                        arguments = json.loads(tool_call.function.arguments)

                        if not isinstance(arguments, dict):
                            raise ValueError("Tool arguments must be a JSON object")

                        function = AGENT_TOOLS.get(function_name)

                        if function is None:
                            raise ValueError("Unknown tool")

                        result = await asyncio.to_thread(
                            function,
                            **arguments,
                        )

                    except Exception:
                        result = {"error": "Tool execution failed. Try another approach."}

                    chat.append({
                        "role": "tool",
                        "tool_call_id": tool_call.id,
                        "content": json.dumps(result, ensure_ascii=False, default=str),
                    })

            return "Не удалось завершить поиск. Попробуй уточнить запрос."

        finally:
            _current_user.reset(token)

async def welcome_back(telegram_id: int) -> str | None:
    history = await load_history(telegram_id, limit=10)

    if not history:
        return None

    profile = await get_profile(telegram_id)
    name = profile.get("name") or "the user"

    dialog = "\n".join(
        f"{'User' if item['role'] == 'user' else 'Zhenya'}: {item['text'][:300]}"
        for item in history
    )

    prompt = f"""
You are Zhenya, a friendly AI travel assistant in a Telegram bot.
The user {name} just pressed /start again. Here is their recent conversation:

{dialog}

Write 1-2 short warm sentences in the language of the conversation:
welcome them back, mention specifically what they were planning
(destination, dates, guests, if known), and offer to continue.
Add that they can send /reset to start over.
Do not invent details that are not in the conversation.
If the conversation contains no travel plans, just welcome them back warmly.
Plain text, no markdown, at most one emoji.
""".strip()

    try:
        response = await asyncio.to_thread(
            client.chat.completions.create,
            model=MODEL,
            messages=[
                {
                    "role": "user",
                    "content": prompt,
                }
            ],
        )

        answer = response.choices[0].message.content

        return answer.strip() if isinstance(answer, str) and answer.strip() else None

    except Exception:
        return None