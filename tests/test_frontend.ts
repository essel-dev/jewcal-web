import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
	buildApiUrl,
	buildShareQuery,
	CITIES,
	clearPrefs,
	findNextZmanIndex,
	formatTime,
	isAfterNightfall,
	isAppMode,
	loadCustomOptions,
	loadPrefs,
	loadTheme,
	loadTimeFormat,
	parseUrlState,
	resolveKeyboardShortcut,
	saveCustomOptions,
	saveTheme,
	saveTimeFormat,
	shiftIsoDate,
	storePrefs,
} from "../src/app.ts";

describe("buildApiUrl", () => {
	it("builds bare /api URL with no params", () => {
		assert.equal(
			buildApiUrl({ origin: "http://localhost:8787" }),
			"http://localhost:8787/api",
		);
	});

	it("prefers jewishDate over gregorianDate", () => {
		const url = buildApiUrl({
			origin: "http://localhost:8787",
			jewishDate: " 5787-1-15 ",
			gregorianDate: "2026-12-28",
		});
		assert.equal(url, "http://localhost:8787/api?jewish_date=5787-1-15");
	});

	it("includes location params and omits default hadlokas/tzeis", () => {
		const url = buildApiUrl({
			origin: "http://localhost:8787",
			gregorianDate: "2024-05-31",
			location: CITIES.jerusalem,
		});
		assert.equal(
			url,
			"http://localhost:8787/api?date=2024-05-31&israel=true&lat=31.76904&lon=35.21633&tz=Asia%2FJerusalem&hadlokas_minutes=40",
		);
	});

	it("includes custom tzeis_minutes and use_tzeis_hakochavim=false", () => {
		const url = buildApiUrl({
			origin: "http://localhost:8787",
			location: {
				lat: "40.71",
				lon: "-74.01",
				tz: "America/New_York",
				israel: false,
				hadlokas: 18,
				tzeis: 42,
				useStars: false,
			},
		});
		assert.equal(
			url,
			"http://localhost:8787/api?lat=40.71&lon=-74.01&tz=America%2FNew_York&tzeis_minutes=42&use_tzeis_hakochavim=false",
		);
	});
	it("includes israel=true when location is null", () => {
		const url = buildApiUrl({
			origin: "http://localhost:8787",
			location: null,
			israel: true,
		});
		assert.equal(url, "http://localhost:8787/api?israel=true");
	});
});

describe("formatTime", () => {
	it("returns null for empty input", () => {
		assert.equal(formatTime(null), null);
		assert.equal(formatTime(""), null);
	});

	it("formats ISO timestamp in the requested timezone", () => {
		assert.equal(formatTime("2024-05-31T16:00:00Z", "Asia/Jerusalem"), "19:00");
		assert.equal(formatTime("2024-05-31T16:00:00Z", "UTC"), "16:00");
		assert.equal(
			formatTime("2024-05-31T16:00:45Z", "Asia/Jerusalem", true),
			"19:00:45",
		);
		assert.equal(
			formatTime("2024-05-31T16:00:45Z", "Asia/Jerusalem", true, true),
			"7:00:45 PM",
		);
	});
});

describe("shiftIsoDate", () => {
	it("shifts dates forward and backward across month and year boundaries", () => {
		assert.equal(shiftIsoDate("2024-05-31", 1), "2024-06-01");
		assert.equal(shiftIsoDate("2024-03-01", -1), "2024-02-29");
		assert.equal(shiftIsoDate("2026-12-31", 1), "2027-01-01");
		assert.equal(shiftIsoDate("2027-01-01", -1), "2026-12-31");
		assert.equal(shiftIsoDate(null, 1), null);
	});
});

describe("CITIES", () => {
	it("has expected Israel and Diaspora defaults", () => {
		assert.equal(CITIES.jerusalem?.israel, true);
		assert.equal(CITIES.jerusalem?.hadlokas, 40);
		assert.equal(CITIES.telaviv?.israel, true);
		assert.equal(CITIES.telaviv?.hadlokas, 20);
		assert.equal(CITIES.newyork?.israel, false);
		assert.equal(CITIES.newyork?.hadlokas, 18);
		assert.equal(CITIES.none, null);
	});
});

describe("isAppMode", () => {
	it("detects .app hostnames and ?mode=app", () => {
		assert.equal(isAppMode("example.app", ""), true);
		assert.equal(isAppMode("localhost", "?mode=app"), true);
		assert.equal(isAppMode("localhost", ""), false);
	});
});

describe("URL state helpers", () => {
	it("returns null when no calendar params are present", () => {
		assert.equal(parseUrlState(""), null);
		assert.equal(parseUrlState("?mode=app"), null);
	});

	it("parses preset, dates, and custom coordinates", () => {
		assert.deepEqual(parseUrlState("?city=antwerp&date=2026-06-19"), {
			city: "antwerp",
			date: "2026-06-19",
		});
		assert.deepEqual(
			parseUrlState(
				"?lat=59.91&lon=10.75&tz=Europe%2FOslo&israel=true&hadlokas=20&tzeis=42&nightfall=minutes",
			),
			{
				city: "custom",
				lat: "59.91",
				lon: "10.75",
				tz: "Europe/Oslo",
				israel: true,
				hadlokas: "20",
				tzeis: "42",
				nightfall: "minutes",
			},
		);
		assert.deepEqual(parseUrlState("?jewish_date=5787-1-15"), {
			jewishDate: "5787-1-15",
		});
	});

	it("builds minimal share query strings and preserves mode", () => {
		assert.equal(
			buildShareQuery({
				city: "jerusalem",
				israel: true,
				hadlokas: "40",
				tzeis: "72",
				nightfall: "stars",
			}),
			"",
		);
		assert.equal(
			buildShareQuery(
				{ city: "antwerp", date: "2026-06-19", israel: false },
				"?mode=app",
			),
			"?mode=app&city=antwerp&date=2026-06-19",
		);
		assert.equal(
			buildShareQuery({
				city: "custom",
				lat: "59.91",
				lon: "10.75",
				tz: "Europe/Oslo",
				nightfall: "minutes",
			}),
			"?lat=59.91&lon=10.75&tz=Europe%2FOslo&nightfall=minutes",
		);
	});
});

describe("resolveKeyboardShortcut", () => {
	it("maps ArrowLeft, ArrowRight, and T/t when no input is focused", () => {
		assert.equal(resolveKeyboardShortcut({ key: "ArrowLeft" }), "prev");
		assert.equal(resolveKeyboardShortcut({ key: "ArrowRight" }), "next");
		assert.equal(resolveKeyboardShortcut({ key: "t" }), "today");
		assert.equal(resolveKeyboardShortcut({ key: "T" }), "today");
		assert.equal(resolveKeyboardShortcut({ key: "Enter" }), null);
	});

	it("ignores shortcuts with modifier keys or focused form controls", () => {
		assert.equal(resolveKeyboardShortcut({ key: "t", ctrlKey: true }), null);
		assert.equal(
			resolveKeyboardShortcut({ key: "ArrowLeft", altKey: true }),
			null,
		);
		assert.equal(
			resolveKeyboardShortcut({ key: "ArrowRight", metaKey: true }),
			null,
		);
		assert.equal(
			resolveKeyboardShortcut({
				key: "t",
				target: { tagName: "INPUT" } as unknown as EventTarget,
			}),
			null,
		);
		assert.equal(
			resolveKeyboardShortcut({
				key: "ArrowLeft",
				target: { tagName: "SELECT" } as unknown as EventTarget,
			}),
			null,
		);
		assert.equal(
			resolveKeyboardShortcut({
				key: "ArrowRight",
				target: { isContentEditable: true } as unknown as EventTarget,
			}),
			null,
		);
	});
});

describe("findNextZmanIndex", () => {
	const times = [
		"2026-12-31T06:00:00Z",
		"2026-12-31T15:00:00Z",
		"2026-12-31T16:30:00Z",
		"N/A",
		"2026-12-31T17:42:00Z",
	];

	it("returns the first upcoming timestamp and skips N/A", () => {
		assert.equal(
			findNextZmanIndex(times, Date.parse("2026-12-31T05:00:00Z")),
			0,
		);
		assert.equal(
			findNextZmanIndex(times, Date.parse("2026-12-31T15:30:00Z")),
			2,
		);
		assert.equal(
			findNextZmanIndex(times, Date.parse("2026-12-31T17:00:00Z")),
			4,
		);
		assert.equal(
			findNextZmanIndex(times, Date.parse("2026-12-31T18:00:00Z")),
			-1,
		);
	});
});

describe("isAfterNightfall", () => {
	it("detects when returned date rolled over to next day", () => {
		assert.equal(isAfterNightfall("2026-12-29", "", "2026-12-28"), true);
		assert.equal(
			isAfterNightfall("2026-12-29", "2026-12-28", "2026-12-28"),
			true,
		);
		assert.equal(
			isAfterNightfall("2026-12-28", "2026-12-28", "2026-12-28"),
			false,
		);
		assert.equal(
			isAfterNightfall("2026-12-27", "2026-12-27", "2026-12-28"),
			false,
		);
	});
});

describe("storage helpers", () => {
	function withMockStorage(fn: (map: Map<string, string>) => void): void {
		const map = new Map<string, string>();
		const prev = globalThis.localStorage;
		globalThis.localStorage = {
			get length() {
				return map.size;
			},
			clear: () => map.clear(),
			key: (i: number) => [...map.keys()][i] ?? null,
			getItem: (k: string) => map.get(k) ?? null,
			setItem: (k: string, v: string) => {
				map.set(k, String(v));
			},
			removeItem: (k: string) => {
				map.delete(k);
			},
		};
		try {
			fn(map);
		} finally {
			globalThis.localStorage = prev;
		}
	}

	it("round-trips prefs and custom options and clears both on clearPrefs", () => {
		withMockStorage(() => {
			assert.equal(loadPrefs(), null);
			assert.equal(loadCustomOptions(), null);

			storePrefs({ city: "jerusalem", israel: true });
			saveCustomOptions({
				hadlokas: "40",
				tzeis: "72",
				israel: true,
				stars: "stars",
			});
			assert.deepEqual(loadPrefs(), { city: "jerusalem", israel: true });
			assert.deepEqual(loadCustomOptions(), {
				hadlokas: "40",
				tzeis: "72",
				israel: true,
				stars: "stars",
			});

			clearPrefs();
			assert.equal(loadPrefs(), null);
			assert.equal(loadCustomOptions(), null);
		});
	});

	it("returns null for malformed JSON in localStorage", () => {
		withMockStorage((map) => {
			map.set("jewcal-prefs", "{broken");
			map.set("jewcal-custom-options", "{broken");
			assert.equal(loadPrefs(), null);
			assert.equal(loadCustomOptions(), null);
		});
	});

	it("round-trips valid theme modes and falls back on invalid values", () => {
		withMockStorage((map) => {
			assert.equal(loadTheme(), "system");
			saveTheme("dark");
			assert.equal(loadTheme(), "dark");
			map.set("jewcal-theme", "neon");
			assert.equal(loadTheme(), "system");
		});
	});

	it("round-trips valid time formats and falls back on invalid values", () => {
		withMockStorage((map) => {
			assert.equal(loadTimeFormat(), "24h");
			saveTimeFormat("12h");
			assert.equal(loadTimeFormat(), "12h");
			map.set("jewcal-time-format", "99h");
			assert.equal(loadTimeFormat(), "24h");
		});
	});
});
