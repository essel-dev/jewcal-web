# <img src="public/favicon.svg" alt="" width="28" align="absmiddle"> jewcal-web

Web app and JSON API for the Jewish (Hebrew) calendar — date conversion, Shabbos & Yom Tov, Issur Melacha, and core Shabbos/Yom Tov zmanim (sunrise, Plag Hamincha, candle lighting, sunset, Tzeis) for Israel and the Diaspora.

Powered by [`jewcal`](https://github.com/essel-dev/jewcal) and hosted on Cloudflare Workers. For offline or high-volume automation, use the `jewcal` Python library directly.

- **Web App ([jewcal.app](https://jewcal.app)):** Interactive lookup with city presets, custom coordinates & timezone, shareable URLs, keyboard navigation, 12h/24h time format, and auto/light/dark themes.
- **JSON API ([jewcal.dev](https://jewcal.dev)):** Interactive URL builder & docs, no API key required, CORS-enabled, and cacheable (`60s` for today, `24h` for explicit dates).

## API Quickstart

```bash
# Today's Jewish date and events (Diaspora schedule)
curl "https://jewcal.dev/api"

# Jewish -> Gregorian date conversion (Israel schedule)
curl "https://jewcal.dev/api?jewish_date=5782-1-15&israel=true"

# Specific Gregorian date with zmanim in Jerusalem
curl "https://jewcal.dev/api?date=2024-05-31&israel=true&lat=31.76904&lon=35.21633&tz=Asia/Jerusalem&hadlokas_minutes=40"
```

### Query Parameters

| Parameter | Example | Description |
| :--- | :--- | :--- |
| `date` | `2026-12-28` | Gregorian date (ISO `YYYY-MM-DD`, default: today). |
| `jewish_date` | `5787-1-15` | Jewish date (`YEAR-MONTH-DAY`, years `3762`–`9999`, cannot combine with `date`). |
| `israel` | `true` | Use Israel 1-day Yom Tov schedule (default: `false`). |
| `lat`, `lon` | `31.77`, `35.22` | Coordinates for zmanim (`-90` to `90`, `-180` to `180`, must be provided together). |
| `tz` | `Asia/Jerusalem` | IANA timezone name (default: `UTC`, requires `lat` & `lon`). |
| `hadlokas_minutes` | `18` | Minutes before sunset for candle lighting (`0`–`120`, default: `18`, requires `lat` & `lon`). |
| `tzeis_minutes` | `72` | Minutes after sunset for Rabbeinu Tam tzeis (`0`–`180`, default: `72`, requires `lat` & `lon`). |
| `use_tzeis_hakochavim` | `true` | Use 3 stars (`true`) or fixed minutes (`false`) for nightfall (default: `true`, requires `lat` & `lon`). |

### Example Response

```json
{
  "jewish_date": {
    "year": 5784,
    "month": 2,
    "day": 23,
    "month_name": "Iyar",
    "is_leap_year": true,
    "gregorian_date": "2024-05-31"
  },
  "events": {
    "shabbos": "Erev Shabbos",
    "yomtov": null,
    "action": "Candles"
  },
  "diaspora": false,
  "zmanim": {
    "sunrise": "2024-05-31T05:34:50.704559+03:00",
    "sunset": "2024-05-31T19:39:12.468117+03:00",
    "plag_hamincha": "2024-05-31T18:11:15.201081+03:00",
    "hadlokas_haneiros": "2024-05-31T18:59:12.468117+03:00",
    "tzeis_hakochavim": "2024-05-31T20:21:11.859783+03:00",
    "tzeis_minutes": "2024-05-31T20:51:12.468117+03:00"
  },
  "is_erev": true,
  "is_shabbos": false,
  "is_yomtov": false,
  "is_issur_melacha": false,
  "is_issur_melacha_now": null,
  "is_after_nightfall": null
}
```

> [!NOTE]
> `is_issur_melacha_now` and `is_after_nightfall` return `true`/`false` only when `lat` & `lon` are provided and both `date` and `jewish_date` query parameters are omitted; otherwise they are `null`.

## Resources

- [jewcal.app](https://jewcal.app) — Web App
- [jewcal.dev](https://jewcal.dev) — Web App + API Explorer
- [jewcal](https://github.com/essel-dev/jewcal) — Core Python Library & CLI
- [JewCal Documentation](https://docs.jewcal.dev/)

*Zmanim are astronomical calculations; consult your local authority for halachic observance.*
