"""Cloudflare Python Worker for JewCal web app and JSON API."""

import json
from datetime import date, datetime
from urllib.parse import parse_qs, urlparse
from zoneinfo import ZoneInfoNotFoundError

from jewcal import JewCal, Location

CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
}


def _parse_bool(raw: str | None, *, default: bool) -> bool:
    """Parse a query-string boolean value."""
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _parse_jewish_date(raw: str) -> tuple[int, int, int]:
    """Parse a YEAR-MONTH-DAY string into (year, month, day)."""
    parts = raw.split("-")
    if len(parts) != 3:
        msg = f"Invalid Jewish date: {raw!r}. Use YEAR-MONTH-DAY (e.g. 5787-1-15)."
        raise ValueError(msg)
    return int(parts[0]), int(parts[1]), int(parts[2])


def handle_api_query(query_string: str) -> tuple[int, dict[str, object], str]:
    """Evaluate /api query parameters and return (status, payload, cache_control).

    Pure-Python helper so API logic can be unit-tested without the Workers runtime.
    """
    params = parse_qs(query_string, keep_blank_values=False)

    def get_one(name: str) -> str | None:
        values = params.get(name)
        return values[0] if values else None

    date_raw = get_one("date")
    jewish_date_raw = get_one("jewish_date")
    if date_raw and jewish_date_raw:
        return (
            400,
            {"error": "Provide either date or jewish_date, not both."},
            "no-store",
        )

    lat_raw = get_one("lat")
    lon_raw = get_one("lon")
    tz_raw = get_one("tz")
    if (lat_raw is None) != (lon_raw is None):
        return (
            400,
            {"error": "lat and lon must be provided together."},
            "no-store",
        )

    location: Location | None = None
    if lat_raw is not None and lon_raw is not None:
        try:
            lat = float(lat_raw)
            lon = float(lon_raw)
            if not (-90 <= lat <= 90):
                msg = "Latitude must be between -90 and 90."
                raise ValueError(msg)
            if not (-180 <= lon <= 180):
                msg = "Longitude must be between -180 and 180."
                raise ValueError(msg)
            hadlokas_minutes = int(get_one("hadlokas_minutes") or 18)
            tzeis_minutes = int(get_one("tzeis_minutes") or 72)
            if not (0 <= hadlokas_minutes <= 120):
                msg = "Candle lighting must be between 0 and 120 minutes."
                raise ValueError(msg)
            if not (0 <= tzeis_minutes <= 180):
                msg = "Tzeis must be between 0 and 180 minutes."
                raise ValueError(msg)
            use_tzeis_hakochavim = _parse_bool(
                get_one("use_tzeis_hakochavim"),
                default=True,
            )
            location = Location(
                latitude=lat,
                longitude=lon,
                use_tzeis_hakochavim=use_tzeis_hakochavim,
                hadlokas_haneiros_minutes=hadlokas_minutes,
                tzeis_minutes=tzeis_minutes,
                timezone=tz_raw or "UTC",
            )
        except (ValueError, ZoneInfoNotFoundError) as exc:
            return 400, {"error": f"Invalid location parameter: {exc}"}, "no-store"
    elif tz_raw is not None:
        return 400, {"error": "tz requires lat and lon."}, "no-store"

    diaspora = not _parse_bool(get_one("israel"), default=False)

    try:
        if jewish_date_raw is not None:
            year, month, day = _parse_jewish_date(jewish_date_raw)
            if year < 3762:
                msg = "Jewish year must be 3762 or later."
                raise ValueError(msg)
            jewcal = JewCal.from_jewish_date(
                year,
                month,
                day,
                location=location,
                diaspora=diaspora,
            )
        else:
            gregorian_date = date.fromisoformat(date_raw) if date_raw else None
            jewcal = JewCal(
                gregorian_date=gregorian_date,
                location=location,
                diaspora=diaspora,
            )
    except ValueError as exc:
        return 400, {"error": str(exc)}, "no-store"

    payload: dict[str, object] = {
        **jewcal.to_dict(),
        "is_erev": jewcal.is_erev(),
        "is_shabbos": jewcal.is_shabbos(),
        "is_yomtov": jewcal.is_yomtov(),
        "is_issur_melacha": jewcal.is_issur_melacha(),
    }
    is_explicit_date = bool(date_raw or jewish_date_raw)
    if location is not None and not is_explicit_date:
        today_in_tz = datetime.now(tz=location.tzinfo).date()
        payload["is_issur_melacha_now"] = jewcal.is_issur_melacha_now()
        payload["is_after_nightfall"] = jewcal.jewish_date.gregorian_date > today_in_tz
    else:
        payload["is_issur_melacha_now"] = None
        payload["is_after_nightfall"] = None

    cache_control = (
        "public, max-age=86400" if is_explicit_date else "public, max-age=60"
    )
    return 200, payload, cache_control


try:
    from workers import Response, WorkerEntrypoint

    class Default(WorkerEntrypoint):
        """Cloudflare Worker entrypoint."""

        async def fetch(self, request):  # type: ignore[no-untyped-def]
            """Route /api to JewCal JSON API and everything else to static assets."""
            parsed = urlparse(str(request.url))
            path = parsed.path.rstrip("/") or "/"

            if path == "/api":
                if request.method == "OPTIONS":
                    return Response("", status=204, headers=CORS_HEADERS)

                status, payload, cache_control = handle_api_query(parsed.query)
                headers = {
                    **CORS_HEADERS,
                    "Content-Type": "application/json; charset=utf-8",
                    "Cache-Control": cache_control,
                }
                return Response(
                    json.dumps(payload, indent=2),
                    status=status,
                    headers=headers,
                )

            return await self.env.ASSETS.fetch(request)
except ImportError:
    # Allows importing handle_api_query in local unittest runs without workers runtime.
    pass
