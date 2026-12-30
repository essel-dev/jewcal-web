"""Unit tests for the jewcal-web /api handler."""

from unittest import TestCase

from src.entry import handle_api_query, render_html_for_host


class ApiQueryTestCase(TestCase):
    """Tests for handle_api_query."""

    def test_gregorian_date_and_location(self) -> None:
        """Test explicit Gregorian date with Jerusalem location."""
        status, payload, cache = handle_api_query(
            "date=2024-05-31&israel=true&lat=31.76904&lon=35.21633"
            "&tz=Asia/Jerusalem&hadlokas_minutes=40",
        )
        self.assertEqual(status, 200)
        self.assertEqual(cache, "public, max-age=86400")
        self.assertFalse(payload["diaspora"])
        self.assertTrue(payload["is_erev"])
        self.assertFalse(payload["is_issur_melacha"])
        self.assertIsNone(payload["is_issur_melacha_now"])
        self.assertIsNone(payload["is_after_nightfall"])

    def test_jewish_date_lookup(self) -> None:
        """Test Jewish -> Gregorian conversion via API."""
        status, payload, _ = handle_api_query("jewish_date=5782-1-15&israel=true")
        self.assertEqual(status, 200)
        jewish_date = payload["jewish_date"]
        assert isinstance(jewish_date, dict)
        self.assertEqual(jewish_date["gregorian_date"], "2022-04-16")
        self.assertTrue(payload["is_issur_melacha"])

    def test_conflicting_date_params(self) -> None:
        """Providing both date and jewish_date returns 400."""
        status, payload, _ = handle_api_query("date=2024-05-31&jewish_date=5784-2-23")
        self.assertEqual(status, 400)
        self.assertIn("error", payload)

    def test_invalid_timezone(self) -> None:
        """Invalid IANA timezone returns 400."""
        status, payload, _ = handle_api_query("lat=31.77&lon=35.22&tz=Invalid/Zone")
        self.assertEqual(status, 400)
        self.assertIn("Invalid location parameter", str(payload["error"]))

    def test_default_empty_query(self) -> None:
        """Empty query defaults to today in diaspora with short cache."""
        status, payload, cache = handle_api_query("")
        self.assertEqual(status, 200)
        self.assertEqual(cache, "public, max-age=60")
        self.assertTrue(payload["diaspora"])
        self.assertIsNone(payload["is_issur_melacha_now"])
        self.assertIsNone(payload["is_after_nightfall"])

    def test_today_with_location_includes_is_issur_melacha_now(self) -> None:
        """Omitting date with a location includes is_issur_melacha_now and is_after_nightfall."""
        status, payload, cache = handle_api_query(
            "lat=40.7128&lon=-74.0060&tz=America/New_York",
        )
        self.assertEqual(status, 200)
        self.assertEqual(cache, "public, max-age=60")
        self.assertIn("is_issur_melacha_now", payload)
        self.assertIsInstance(payload["is_issur_melacha_now"], bool)
        self.assertIn("is_after_nightfall", payload)
        self.assertIsInstance(payload["is_after_nightfall"], bool)

    def test_partial_location_params(self) -> None:
        """Providing only lat, only lon, or tz without coordinates returns 400."""
        for query in ("lat=31.77", "lon=35.22", "tz=Asia/Jerusalem"):
            with self.subTest(query=query):
                status, payload, cache = handle_api_query(query)
                self.assertEqual(status, 400)
                self.assertEqual(cache, "no-store")
                self.assertIn("error", payload)

    def test_out_of_range_and_non_numeric_location(self) -> None:
        """Out-of-range coordinates/minutes or non-numeric values return 400."""
        bad_queries = (
            "lat=91&lon=0",
            "lat=0&lon=-181",
            "lat=abc&lon=0",
            "lat=31.77&lon=35.22&hadlokas_minutes=121",
            "lat=31.77&lon=35.22&tzeis_minutes=181",
            "lat=31.77&lon=35.22&hadlokas_minutes=abc",
        )
        for query in bad_queries:
            with self.subTest(query=query):
                status, payload, cache = handle_api_query(query)
                self.assertEqual(status, 400)
                self.assertEqual(cache, "no-store")
                self.assertIn("Invalid location parameter", str(payload["error"]))

    def test_invalid_dates(self) -> None:
        """Malformed Gregorian or Jewish dates return 400."""
        for query in (
            "date=not-a-date",
            "date=2024-02-30",
            "jewish_date=5784-1",
            "jewish_date=a-b-c",
        ):
            with self.subTest(query=query):
                status, payload, cache = handle_api_query(query)
                self.assertEqual(status, 400)
                self.assertEqual(cache, "no-store")
                self.assertIn("error", payload)

    def test_use_tzeis_hakochavim_false_and_tzeis_minutes(self) -> None:
        """Custom use_tzeis_hakochavim=false and tzeis_minutes are accepted."""
        status, payload, _ = handle_api_query(
            "date=2024-05-31&lat=40.7128&lon=-74.0060&tz=America/New_York"
            "&use_tzeis_hakochavim=false&tzeis_minutes=42",
        )
        self.assertEqual(status, 200)
        self.assertTrue(payload["diaspora"])

    def test_jewish_year_before_1ce_returns_friendly_error(self) -> None:
        """Jewish years before 3762 return a friendly 400 error."""
        status, payload, cache = handle_api_query("jewish_date=1-1-1")
        self.assertEqual(status, 400)
        self.assertEqual(cache, "no-store")
        self.assertIn("3762", str(payload["error"]))

    def test_no_location_with_israel_schedule(self) -> None:
        """israel=true works without lat/lon (date-only Israel schedule)."""
        status, payload, _ = handle_api_query("date=2024-05-31&israel=true")
        self.assertEqual(status, 200)
        self.assertFalse(payload["diaspora"])
        self.assertIsNone(payload["zmanim"])

    def test_specific_field_validation_errors(self) -> None:
        """Each out-of-range location field reports its own plain-English message."""
        cases = (
            ("lat=91&lon=0", "Latitude"),
            ("lat=0&lon=181", "Longitude"),
            ("lat=31.77&lon=35.22&hadlokas_minutes=121", "Candle lighting"),
            ("lat=31.77&lon=35.22&tzeis_minutes=181", "Tzeis"),
        )
        for query, expected in cases:
            with self.subTest(query=query):
                status, payload, _ = handle_api_query(query)
                self.assertEqual(status, 400)
                self.assertIn(expected, str(payload["error"]))

    def test_boolean_query_variants(self) -> None:
        """Truthy and falsy boolean strings are parsed consistently."""
        for val, expected_diaspora in (
            ("1", False),
            ("yes", False),
            ("on", False),
            ("true", False),
            ("0", True),
            ("false", True),
            ("no", True),
        ):
            with self.subTest(israel=val):
                status, payload, _ = handle_api_query(f"date=2024-05-31&israel={val}")
                self.assertEqual(status, 200)
                self.assertEqual(payload["diaspora"], expected_diaspora)

    def test_boundary_minutes_values(self) -> None:
        """Boundary values 0/120 for hadlokas and 0/180 for tzeis are accepted."""
        for query in (
            "date=2024-05-31&lat=31.77&lon=35.22&hadlokas_minutes=0&tzeis_minutes=0",
            "date=2024-05-31&lat=31.77&lon=35.22&hadlokas_minutes=120&tzeis_minutes=180",
        ):
            with self.subTest(query=query):
                status, _, _ = handle_api_query(query)
                self.assertEqual(status, 200)

    def test_leap_year_adar_ii(self) -> None:
        """Month 13 (Adar II) succeeds in leap years and returns 400 in non-leap years."""
        status_ok, payload_ok, _ = handle_api_query("jewish_date=5787-13-14")
        self.assertEqual(status_ok, 200)
        jd = payload_ok["jewish_date"]
        assert isinstance(jd, dict)
        self.assertTrue(jd["is_leap_year"])

        status_bad, payload_bad, _ = handle_api_query("jewish_date=5786-13-14")
        self.assertEqual(status_bad, 400)
        self.assertIn("error", payload_bad)

    def test_render_html_for_host(self) -> None:
        """Per-host SEO metadata and staging noindex headers are applied."""
        sample = (
            '<head><title>Old</title><meta name="description" content="Old"></head>'
        )

        app_html, app_headers = render_html_for_host(sample, "jewcal.app")
        self.assertIn("JewCal — Jewish Calendar, Shabbos, Yom Tov", app_html)
        self.assertIn('<meta property="og:title"', app_html)
        self.assertIn(
            '<meta property="og:url" content="https://jewcal.app/">', app_html
        )
        self.assertIn('<link rel="canonical" href="https://jewcal.app/">', app_html)
        self.assertEqual(app_headers, {})

        dev_html, dev_headers = render_html_for_host(sample, "jewcal.dev")
        self.assertIn("JewCal API — Jewish Calendar", dev_html)
        self.assertIn(
            '<meta property="og:url" content="https://jewcal.dev/">', dev_html
        )
        self.assertIn('<link rel="canonical" href="https://jewcal.dev/">', dev_html)
        self.assertEqual(dev_headers, {})

        staging_html, staging_headers = render_html_for_host(sample, "dev.jewcal.app")
        self.assertEqual(staging_headers, {"X-Robots-Tag": "noindex, nofollow"})
        self.assertNotIn('rel="canonical"', staging_html)
        self.assertNotIn('property="og:url"', staging_html)

    def test_strict_validation_for_year_booleans_and_location_options(self) -> None:
        """Huge Jewish years, invalid booleans, and orphan zmanim params return 400."""
        status_huge, payload_huge, _ = handle_api_query("jewish_date=1000000000-2-1")
        self.assertEqual(status_huge, 400)
        self.assertIn("3762 and 9999", str(payload_huge["error"]))

        status_bool, payload_bool, _ = handle_api_query("israel=maybe")
        self.assertEqual(status_bool, 400)
        self.assertIn("Invalid israel", str(payload_bool["error"]))

        for param in (
            "hadlokas_minutes=40",
            "tzeis_minutes=72",
            "use_tzeis_hakochavim=false",
        ):
            with self.subTest(param=param):
                status, payload, _ = handle_api_query(param)
                self.assertEqual(status, 400)
                self.assertIn("requires lat and lon", str(payload["error"]))
