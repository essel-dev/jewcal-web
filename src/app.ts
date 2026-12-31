import {
	type CustomOptions,
	clearPrefs,
	loadCustomOptions,
	loadPrefs,
	loadTheme,
	type SavedPrefs,
	saveCustomOptions,
	saveTheme,
	savePrefs as storePrefs,
	type ThemeMode,
} from "./storage.ts";

export {
	clearPrefs,
	loadCustomOptions,
	loadPrefs,
	loadTheme,
	saveCustomOptions,
	saveTheme,
	storePrefs,
};

export interface CityLocation {
	lat: number | string;
	lon: number | string;
	tz: string;
	israel: boolean;
	hadlokas?: number;
	tzeis?: number;
	useStars?: boolean;
}

export interface ApiUrlOptions {
	origin: string;
	jewishDate?: string;
	gregorianDate?: string;
	location?: CityLocation | null;
	israel?: boolean;
}

interface ApiResponse {
	error?: string;
	diaspora: boolean;
	is_issur_melacha: boolean;
	jewish_date: {
		year: number;
		month: number;
		day: number;
		month_name: string;
		is_leap_year: boolean;
		gregorian_date: string;
	};
	events: {
		shabbos: string | null;
		yomtov: string | null;
		action: string | null;
	};
	zmanim?: {
		sunrise?: string | null;
		plag_hamincha?: string | null;
		hadlokas_haneiros?: string | null;
		sunset?: string | null;
		tzeis_hakochavim?: string | null;
		tzeis_minutes?: string | null;
	};
}

const DEFAULT_HADLOKAS = 18;
const DEFAULT_TZEIS = 72;

export const CITIES: Record<string, CityLocation | null> = {
	jerusalem: {
		lat: 31.76904,
		lon: 35.21633,
		tz: "Asia/Jerusalem",
		israel: true,
		hadlokas: 40,
	},
	telaviv: {
		lat: 32.0853,
		lon: 34.78177,
		tz: "Asia/Jerusalem",
		israel: true,
		hadlokas: 20,
	},
	newyork: {
		lat: 40.71278,
		lon: -74.00597,
		tz: "America/New_York",
		israel: false,
		hadlokas: 18,
	},
	london: {
		lat: 51.50722,
		lon: -0.1275,
		tz: "Europe/London",
		israel: false,
		hadlokas: 18,
	},
	antwerp: {
		lat: 51.21945,
		lon: 4.40246,
		tz: "Europe/Brussels",
		israel: false,
		hadlokas: 18,
	},
	losangeles: {
		lat: 34.05223,
		lon: -118.24368,
		tz: "America/Los_Angeles",
		israel: false,
		hadlokas: 18,
	},
	none: null,
};

export function formatTime(
	iso: string | null | undefined,
	tz = "UTC",
	includeSeconds = false,
): string | null {
	if (!iso) return null;
	const d = new Date(iso);
	return d.toLocaleTimeString([], {
		hour: "2-digit",
		minute: "2-digit",
		...(includeSeconds ? { second: "2-digit" } : {}),
		hour12: false,
		timeZone: tz || "UTC",
	});
}

export function buildApiUrl({
	origin,
	jewishDate = "",
	gregorianDate = "",
	location = null,
	israel = false,
}: ApiUrlOptions): string {
	const params = new URLSearchParams();
	const jewish = jewishDate.trim();
	if (jewish) {
		params.set("jewish_date", jewish);
	} else if (gregorianDate) {
		params.set("date", gregorianDate);
	}
	if (location ? location.israel : israel) {
		params.set("israel", "true");
	}
	if (location) {
		params.set("lat", String(location.lat));
		params.set("lon", String(location.lon));
		params.set("tz", location.tz);
		if (location.hadlokas !== undefined && location.hadlokas !== 18) {
			params.set("hadlokas_minutes", String(location.hadlokas));
		}
		if (location.tzeis !== undefined && location.tzeis !== 72) {
			params.set("tzeis_minutes", String(location.tzeis));
		}
		if (location.useStars === false) {
			params.set("use_tzeis_hakochavim", "false");
		}
	}
	const qs = params.toString();
	return `${origin}/api${qs ? `?${qs}` : ""}`;
}

export function shiftIsoDate(
	isoDate: string | null,
	deltaDays: number,
): string | null {
	if (!isoDate) return null;
	const d = new Date(`${isoDate}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + deltaDays);
	return d.toISOString().slice(0, 10);
}

export function findNextZmanIndex(
	timestamps: (string | null | undefined)[],
	nowMs = Date.now(),
): number {
	for (let i = 0; i < timestamps.length; i++) {
		const ts = timestamps[i];
		if (!ts || ts === "N/A") continue;
		const ms = Date.parse(ts);
		if (!Number.isNaN(ms) && ms > nowMs) return i;
	}
	return -1;
}

export function isAfterNightfall(
	returnedDate: string,
	requestedDate: string,
	todayInTz: string,
): boolean {
	const reference = requestedDate || todayInTz;
	return Boolean(returnedDate && reference && returnedDate > reference);
}

export function isAppMode(hostname: string, search = ""): boolean {
	return (
		hostname.endsWith(".app") ||
		new URLSearchParams(search).get("mode") === "app"
	);
}

export type ShortcutAction = "prev" | "next" | "today" | null;

export function resolveKeyboardShortcut(e: {
	key: string;
	metaKey?: boolean;
	ctrlKey?: boolean;
	altKey?: boolean;
	target?: EventTarget | null;
}): ShortcutAction {
	if (e.metaKey || e.ctrlKey || e.altKey) return null;
	const target = e.target as {
		tagName?: string;
		isContentEditable?: boolean;
	} | null;
	const tag = target?.tagName?.toUpperCase();
	if (
		tag === "INPUT" ||
		tag === "TEXTAREA" ||
		tag === "SELECT" ||
		target?.isContentEditable
	) {
		return null;
	}
	if (e.key === "ArrowLeft") return "prev";
	if (e.key === "ArrowRight") return "next";
	if (e.key === "t" || e.key === "T") return "today";
	return null;
}

if (typeof document !== "undefined") {
	const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
		const el = document.getElementById(id);
		if (!el) throw new Error(`Missing element #${id}`);
		return el as T;
	};

	const cityEl = $<HTMLSelectElement>("city");
	const customLatEl = $<HTMLInputElement>("custom-lat");
	const customLonEl = $<HTMLInputElement>("custom-lon");
	const customTzEl = $<HTMLInputElement>("custom-tz");
	const customHadlokasEl = $<HTMLInputElement>("custom-hadlokas");
	const customTzeisEl = $<HTMLInputElement>("custom-tzeis");
	const customIsraelEl = $<HTMLInputElement>("custom-israel");
	const customStarsEl = $<HTMLSelectElement>("custom-stars");
	const customFieldsEl = $("custom-fields");
	const dateInputEl = $<HTMLInputElement>("date-input");
	const jewishDayEl = $<HTMLInputElement>("jewish-day");
	const jewishMonthEl = $<HTMLSelectElement>("jewish-month");
	const jewishYearEl = $<HTMLInputElement>("jewish-year");

	function syncDateEmpty(): void {
		dateInputEl.classList.toggle("is-empty", !dateInputEl.value);
	}

	function syncMonthEmpty(): void {
		jewishMonthEl.classList.toggle("is-empty", !jewishMonthEl.value);
	}

	let currentGregorianDate: string | null = null;
	let currentJewishYear: number | null = null;
	let lastValidLocation: CityLocation | null = null;
	let previousCity = "jerusalem";
	let savedCustomOptions: CustomOptions | null = loadCustomOptions();

	function getJewishDateValue(): string {
		const m = jewishMonthEl.value;
		if (!m) return "";
		const y =
			jewishYearEl.value.trim() ||
			(currentJewishYear ? String(currentJewishYear) : "");
		const d = jewishDayEl.value.trim() || "1";
		return y ? `${y}-${m}-${d}` : "";
	}

	function hasPartialJewishDate(): boolean {
		return Boolean(
			!jewishMonthEl.value &&
				(jewishDayEl.value.trim() || jewishYearEl.value.trim()),
		);
	}

	function clearJewishDate(): void {
		jewishDayEl.value = "";
		jewishMonthEl.value = "";
		jewishYearEl.value = "";
		jewishMonthEl.classList.remove("input-invalid");
		syncMonthEmpty();
	}

	function getDefaultHadlokas(cityKey = cityEl.value): number {
		return CITIES[cityKey]?.hadlokas ?? DEFAULT_HADLOKAS;
	}

	function syncTzeisOptionLabel(): void {
		const mins = customTzeisEl.value.trim() || String(DEFAULT_TZEIS);
		$("tzeis-min-option").textContent = `Tzeis (${mins}m)`;
	}

	function syncOptionPlaceholders(): void {
		customHadlokasEl.placeholder = String(getDefaultHadlokas());
		customTzeisEl.placeholder = String(DEFAULT_TZEIS);
	}

	function syncZmanimDisabled(): void {
		const isNone = cityEl.value === "none";
		customHadlokasEl.disabled = isNone;
		customTzeisEl.disabled = isNone;
		customStarsEl.disabled = isNone;
	}

	function applyPresetOptions(cityKey: string): void {
		const preset = CITIES[cityKey];
		if (!preset) return;
		customHadlokasEl.value = String(getDefaultHadlokas(cityKey));
		customTzeisEl.value = String(preset.tzeis ?? DEFAULT_TZEIS);
		customIsraelEl.checked = preset.israel;
		customStarsEl.value = preset.useStars === false ? "minutes" : "stars";
		syncOptionPlaceholders();
		syncTzeisOptionLabel();
	}

	function validateZmanimOptions(): string | null {
		const hadlokasRaw = customHadlokasEl.value.trim();
		const tzeisRaw = customTzeisEl.value.trim();
		const hadlokas = hadlokasRaw ? Number(hadlokasRaw) : getDefaultHadlokas();
		const tzeis = tzeisRaw ? Number(tzeisRaw) : DEFAULT_TZEIS;
		const badHadlokas =
			Number.isNaN(hadlokas) || hadlokas < 0 || hadlokas > 120;
		const badTzeis = Number.isNaN(tzeis) || tzeis < 0 || tzeis > 180;
		customHadlokasEl.classList.toggle("input-invalid", badHadlokas);
		customTzeisEl.classList.toggle("input-invalid", badTzeis);
		$("zmanim-options").classList.toggle("has-error", badHadlokas || badTzeis);
		const errors: string[] = [];
		if (badHadlokas) errors.push("Candle lighting must be 0–120 minutes.");
		if (badTzeis) errors.push("Tzeis must be 0–180 minutes.");
		return errors.length ? errors.join("\n") : null;
	}

	function getActiveLocation(): CityLocation | null {
		const sel = cityEl.value;
		const hadlokas = customHadlokasEl.value.trim()
			? Number(customHadlokasEl.value)
			: getDefaultHadlokas(sel);
		const tzeis = customTzeisEl.value.trim()
			? Number(customTzeisEl.value)
			: DEFAULT_TZEIS;
		const israel = customIsraelEl.checked;
		const useStars = customStarsEl.value !== "minutes";
		if (sel === "custom") {
			const lat = customLatEl.value.trim();
			const lon = customLonEl.value.trim();
			if (!lat || !lon) return null;
			return {
				lat,
				lon,
				tz:
					customTzEl.value.trim() ||
					Intl.DateTimeFormat().resolvedOptions().timeZone ||
					"UTC",
				israel,
				hadlokas,
				tzeis,
				useStars,
			};
		}
		const preset = CITIES[sel];
		if (!preset) return null;
		return {
			...preset,
			israel,
			hadlokas,
			tzeis,
			useStars,
		};
	}

	function shiftDay(delta: number): void {
		const baseDate = dateInputEl.value || currentGregorianDate;
		const next = shiftIsoDate(baseDate, delta);
		if (!next) return;
		clearJewishDate();
		dateInputEl.value = next;
		syncDateEmpty();
		void load(true);
	}

	function savePrefs(): void {
		const prefs: SavedPrefs = {
			city: cityEl.value,
			lat: customLatEl.value,
			lon: customLonEl.value,
			tz: customTzEl.value,
			hadlokas: customHadlokasEl.value,
			tzeis: customTzeisEl.value,
			israel: customIsraelEl.checked,
			stars: customStarsEl.value !== "minutes",
		};
		storePrefs(prefs);
	}

	function restorePrefs(): void {
		const saved = loadPrefs();
		if (!saved) return;
		if (saved.city) cityEl.value = saved.city;
		if (saved.lat) customLatEl.value = saved.lat;
		if (saved.lon) customLonEl.value = saved.lon;
		if (saved.tz) customTzEl.value = saved.tz;
		if (saved.hadlokas) customHadlokasEl.value = saved.hadlokas;
		if (saved.tzeis) customTzeisEl.value = saved.tzeis;
		if (typeof saved.israel === "boolean")
			customIsraelEl.checked = saved.israel;
		if (typeof saved.stars === "boolean")
			customStarsEl.value = saved.stars ? "stars" : "minutes";
		customFieldsEl.classList.toggle("open", cityEl.value === "custom");
	}

	function updateApiUrlPreview(locOverride?: CityLocation | null): string {
		let location = locOverride;
		if (location === undefined) {
			location =
				validateZmanimOptions() && lastValidLocation
					? lastValidLocation
					: getActiveLocation();
		}
		const url = buildApiUrl({
			origin: window.location.origin,
			jewishDate: getJewishDateValue(),
			gregorianDate: dateInputEl.value,
			location,
			israel: customIsraelEl.checked,
		});
		const escaped = url
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;");
		$("api-url").innerHTML = escaped.replace(/&amp;/g, "<wbr>&amp;");
		$<HTMLAnchorElement>("open-api-link").href = url;
		return url;
	}

	function clearHeroOnError(
		subtitle = "Check your settings below or click Reset defaults.",
	): void {
		currentGregorianDate = null;
		$("jewish-date").textContent = "Unable to load";
		$("gregorian-date").textContent = subtitle;
		$("badges").innerHTML = "";
		$("zmanim").innerHTML = "";
	}

	function showError(msg: string): void {
		const errEl = $("error");
		errEl.textContent = msg;
		errEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
	}

	async function load(useLastValidOnError = false): Promise<void> {
		if (hasPartialJewishDate()) {
			showError("Please select a Month for the Jewish date.");
			return;
		}
		const optionsError = validateZmanimOptions();
		const missingCustomCoords =
			cityEl.value === "custom" &&
			(!customLatEl.value.trim() || !customLonEl.value.trim());

		let loc: CityLocation | null;
		if (optionsError || missingCustomCoords) {
			if (!useLastValidOnError || !lastValidLocation) {
				showError(optionsError || "Please enter both Latitude and Longitude.");
				clearHeroOnError();
				return;
			}
			loc = lastValidLocation;
		} else {
			loc = getActiveLocation();
			$("error").textContent = "";
		}

		const url = updateApiUrlPreview(loc);
		const loadingTimer = setTimeout(() => {
			$("result-card").classList.add("loading");
		}, 150);

		try {
			const res = await fetch(url);
			const data = (await res.json()) as ApiResponse;
			if (!res.ok) {
				showError(data.error || "Request failed");
				clearHeroOnError();
				return;
			}
			if (!optionsError && !missingCustomCoords) {
				lastValidLocation = loc;
				savePrefs();
			}
			const jd = data.jewish_date;
			currentGregorianDate = jd.gregorian_date;
			if (currentJewishYear === null) {
				currentJewishYear = jd.year;
				jewishYearEl.placeholder = String(jd.year);
			}
			const todayInTz = new Date().toLocaleDateString("en-CA", {
				timeZone: loc?.tz ?? "UTC",
			});
			const isLiveToday = !dateInputEl.value && !getJewishDateValue();
			$<HTMLButtonElement>("today-btn").disabled = isLiveToday;
			$<HTMLButtonElement>("clear-date-btn").disabled = isLiveToday;
			const formattedGregorian = new Date(
				`${jd.gregorian_date}T12:00:00Z`,
			).toLocaleDateString(undefined, {
				weekday: "long",
				day: "numeric",
				month: "short",
				year: "numeric",
				timeZone: "UTC",
			});
			$("jewish-date").textContent = `${jd.day} ${jd.month_name} ${jd.year}`;
			const subParts = [
				formattedGregorian,
				data.diaspora ? "Diaspora schedule" : "Israel schedule",
			];
			if (loc?.tz) {
				const tzLabel = loc.tz.replaceAll("_", " ");
				if (isLiveToday || jd.gregorian_date === todayInTz) {
					const nowInTz = new Date().toLocaleTimeString("en-GB", {
						hour: "2-digit",
						minute: "2-digit",
						hour12: false,
						timeZone: loc.tz,
					});
					subParts.push(`${tzLabel} (${nowInTz})`);
				} else {
					subParts.push(tzLabel);
				}
			}
			$("gregorian-date").innerHTML = subParts
				.map((part) => `<span>${part}</span>`)
				.join('<span class="sep" aria-hidden="true">·</span>');

			const badges: string[] = [];
			if (jd.is_leap_year) {
				badges.push('<span class="badge">Leap year</span>');
			}
			if (
				!getJewishDateValue() &&
				isAfterNightfall(jd.gregorian_date, dateInputEl.value, todayInTz)
			) {
				badges.push('<span class="badge night">After nightfall</span>');
			}
			for (const event of [data.events.shabbos, data.events.yomtov]) {
				if (event) {
					badges.push(`<span class="badge event">${event}</span>`);
				}
			}
			if (data.events.action) {
				badges.push(`<span class="badge">${data.events.action}</span>`);
			}
			if (data.is_issur_melacha) {
				badges.push('<span class="badge issur">Issur Melacha</span>');
			}
			$("badges").innerHTML = badges.join("");

			if (data.zmanim) {
				const tzeisMin = loc?.tzeis ?? 72;
				const hadlokasMin = loc?.hadlokas ?? 18;
				const tz = loc?.tz ?? "UTC";
				const items: [string, string | null | undefined, string?][] = [
					["Sunrise", data.zmanim.sunrise],
					["Plag Hamincha", data.zmanim.plag_hamincha],
					[`Candles (${hadlokasMin}m)`, data.zmanim.hadlokas_haneiros],
					["Sunset", data.zmanim.sunset],
					[
						"Tzeis (3 stars)",
						data.zmanim.tzeis_hakochavim ?? "N/A",
						data.zmanim.tzeis_hakochavim
							? undefined
							: "Sky does not get dark enough (8.5° below horizon) at this latitude and date",
					],
					[`Tzeis (${tzeisMin}m)`, data.zmanim.tzeis_minutes],
				];
				const visibleItems = items.filter(
					(entry): entry is [string, string, string?] => Boolean(entry[1]),
				);
				const nextIdx =
					isLiveToday || jd.gregorian_date === todayInTz
						? findNextZmanIndex(visibleItems.map(([, v]) => v))
						: -1;
				$("zmanim").innerHTML = visibleItems
					.map(([label, v, title], idx) => {
						const titleAttr = title ? ` title="${title}"` : "";
						const nextClass = idx === nextIdx ? " zman-next" : "";
						const nextTag =
							idx === nextIdx ? '<span class="zman-next-tag">Next</span>' : "";
						if (v === "N/A") {
							return `
            <div class="zman${nextClass}"${titleAttr}>
              <div class="zman-label"><span>${label}</span>${nextTag}</div>
              <div class="zman-time">N/A</div>
            </div>
          `;
						}
						const full = formatTime(v, tz, true) ?? "";
						const hm = full.slice(0, 5);
						const sec = full.slice(5);
						return `
            <div class="zman${nextClass}"${titleAttr}>
              <div class="zman-label"><span>${label}</span>${nextTag}</div>
              <div class="zman-time">${hm}<span class="zman-sec">${sec}</span></div>
            </div>
          `;
					})
					.join("");
			} else {
				$("zmanim").innerHTML = "";
			}
			const card = $("result-card");
			card.classList.remove("refreshed");
			void card.offsetWidth;
			card.classList.add("refreshed");
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			$("error").textContent = `Could not reach API: ${msg}`;
			clearHeroOnError("Check your connection or click Reset defaults.");
		} finally {
			clearTimeout(loadingTimer);
			$("result-card").classList.remove("loading");
		}
	}

	let liveTimer: ReturnType<typeof setTimeout> | undefined;

	function scheduleLiveLoad(): void {
		clearTimeout(liveTimer);
		liveTimer = setTimeout(() => {
			if (hasPartialJewishDate()) {
				jewishMonthEl.classList.add("input-invalid");
				showError("Please select a Month for the Jewish date.");
				return;
			}
			jewishMonthEl.classList.remove("input-invalid");
			if (
				cityEl.value === "custom" &&
				(!customLatEl.value.trim() || !customLonEl.value.trim())
			) {
				return;
			}
			void load();
		}, 400);
	}

	$("lookup-form").addEventListener("submit", (e) => {
		e.preventDefault();
		clearTimeout(liveTimer);
		void load();
	});
	$("lookup-form").addEventListener("input", () => {
		updateApiUrlPreview();
	});
	$("lookup-form").addEventListener("change", () => {
		updateApiUrlPreview();
	});
	$("reset-btn").addEventListener("click", () => {
		clearPrefs();
		savedCustomOptions = null;
		previousCity = "jerusalem";
		cityEl.value = "jerusalem";
		customLatEl.value = "";
		customLonEl.value = "";
		customTzEl.value = "";
		applyPresetOptions("jerusalem");
		customFieldsEl.classList.remove("open");
		syncZmanimDisabled();
		dateInputEl.value = "";
		clearJewishDate();
		syncDateEmpty();
		void load();
	});
	$("prev-day").addEventListener("click", () => shiftDay(-1));
	$("next-day").addEventListener("click", () => shiftDay(1));
	function goToToday(): void {
		dateInputEl.value = "";
		clearJewishDate();
		syncDateEmpty();
		void load(true);
	}
	$("today-btn").addEventListener("click", goToToday);
	$("clear-date-btn").addEventListener("click", goToToday);
	document.querySelector(".brand-title")?.addEventListener("click", goToToday);
	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape" && document.activeElement instanceof HTMLElement) {
			const tag = document.activeElement.tagName;
			if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
				document.activeElement.blur();
				return;
			}
		}
		const action = resolveKeyboardShortcut(e);
		if (action === "prev") {
			e.preventDefault();
			shiftDay(-1);
		} else if (action === "next") {
			e.preventDefault();
			shiftDay(1);
		} else if (
			action === "today" &&
			!$<HTMLButtonElement>("today-btn").disabled
		) {
			e.preventDefault();
			goToToday();
		}
	});
	cityEl.addEventListener("change", () => {
		if (previousCity === "custom") {
			savedCustomOptions = {
				hadlokas: customHadlokasEl.value,
				tzeis: customTzeisEl.value,
				israel: customIsraelEl.checked,
				stars: customStarsEl.value,
			};
			saveCustomOptions(savedCustomOptions);
		}
		const isCustom = cityEl.value === "custom";
		previousCity = cityEl.value;
		customFieldsEl.classList.toggle("open", isCustom);
		syncZmanimDisabled();
		if (isCustom) {
			if (!customTzEl.value) {
				customTzEl.value =
					Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
			}
			if (savedCustomOptions) {
				customHadlokasEl.value = savedCustomOptions.hadlokas;
				customTzeisEl.value = savedCustomOptions.tzeis;
				customIsraelEl.checked = savedCustomOptions.israel;
				customStarsEl.value = savedCustomOptions.stars;
			} else {
				customHadlokasEl.value = String(DEFAULT_HADLOKAS);
				customTzeisEl.value = String(DEFAULT_TZEIS);
				customIsraelEl.checked = customTzEl.value === "Asia/Jerusalem";
				customStarsEl.value = "stars";
			}
			syncOptionPlaceholders();
			syncTzeisOptionLabel();
			if (customLatEl.value.trim() && customLonEl.value.trim()) {
				void load();
			}
		} else {
			applyPresetOptions(cityEl.value);
			void load();
		}
	});
	dateInputEl.addEventListener("click", () => {
		try {
			dateInputEl.showPicker?.();
		} catch {
			// Ignore on browsers that restrict showPicker().
		}
	});
	dateInputEl.addEventListener("paste", (e) => {
		const raw = e.clipboardData?.getData("text")?.trim() ?? "";
		const match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(raw);
		if (!match) return;
		e.preventDefault();
		const iso = `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
		dateInputEl.value = iso;
		if (dateInputEl.value) {
			clearJewishDate();
			syncDateEmpty();
			updateApiUrlPreview();
			void load();
		}
	});
	dateInputEl.addEventListener("input", syncDateEmpty);
	dateInputEl.addEventListener("change", () => {
		syncDateEmpty();
		clearJewishDate();
		void load();
	});
	const onJewishInput = (): void => {
		syncMonthEmpty();
		if (jewishDayEl.value || jewishMonthEl.value || jewishYearEl.value) {
			dateInputEl.value = "";
			syncDateEmpty();
		}
	};
	jewishDayEl.addEventListener("input", () => {
		onJewishInput();
		scheduleLiveLoad();
	});
	jewishYearEl.addEventListener("input", () => {
		onJewishInput();
		scheduleLiveLoad();
	});
	jewishMonthEl.addEventListener("change", () => {
		onJewishInput();
		if (getJewishDateValue()) void load();
	});
	customTzeisEl.addEventListener("input", syncTzeisOptionLabel);
	customTzeisEl.addEventListener("blur", () => {
		if (!customTzeisEl.value.trim()) {
			customTzeisEl.value = String(DEFAULT_TZEIS);
			syncTzeisOptionLabel();
		}
	});
	customHadlokasEl.addEventListener("blur", () => {
		if (!customHadlokasEl.value.trim()) {
			customHadlokasEl.value = String(getDefaultHadlokas());
		}
	});
	for (const el of [
		customLatEl,
		customLonEl,
		customTzEl,
		customHadlokasEl,
		customTzeisEl,
	]) {
		el.addEventListener("input", scheduleLiveLoad);
	}
	const onCustomToggle = (): void => {
		if (
			cityEl.value !== "custom" ||
			(customLatEl.value.trim() && customLonEl.value.trim())
		) {
			void load();
		}
	};
	customIsraelEl.addEventListener("change", onCustomToggle);
	customStarsEl.addEventListener("change", onCustomToggle);
	$("copy-btn").addEventListener("click", async () => {
		await navigator.clipboard.writeText($("api-url").textContent || "");
		$("copy-btn").textContent = "Copied!";
		setTimeout(() => {
			$("copy-btn").textContent = "Copy";
		}, 1500);
	});

	const THEMES: ThemeMode[] = ["system", "light", "dark"];
	const THEME_ICONS: Record<ThemeMode, string> = {
		system:
			'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none"/></svg>',
		light:
			'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
		dark: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
	};
	const THEME_LABELS: Record<ThemeMode, string> = {
		system: "Auto",
		light: "Light",
		dark: "Dark",
	};
	function applyTheme(mode: ThemeMode): void {
		if (mode === "system") {
			document.documentElement.removeAttribute("data-theme");
		} else {
			document.documentElement.setAttribute("data-theme", mode);
		}
		$("theme-btn").innerHTML =
			`${THEME_ICONS[mode]}<span>${THEME_LABELS[mode]}</span>`;
		saveTheme(mode);
	}
	const savedTheme = loadTheme();
	applyTheme(THEMES.includes(savedTheme) ? savedTheme : "system");
	$("theme-btn").addEventListener("click", () => {
		const osIsLight = window.matchMedia(
			"(prefers-color-scheme: light)",
		).matches;
		const cycle: ThemeMode[] = osIsLight
			? ["system", "dark", "light"]
			: ["system", "light", "dark"];
		const cur = loadTheme();
		applyTheme(cycle[(cycle.indexOf(cur) + 1) % cycle.length]);
	});

	if (isAppMode(window.location.hostname, window.location.search)) {
		document.documentElement.classList.add("app-mode");
	}

	const allTimezones =
		typeof Intl.supportedValuesOf === "function"
			? Intl.supportedValuesOf("timeZone")
			: [];
	const tzDropdownEl = $("tz-dropdown");
	let tzMatches: string[] = [];
	let tzActiveIndex = -1;

	function selectTimezone(tz: string): void {
		customTzEl.value = tz;
		tzDropdownEl.hidden = true;
		tzActiveIndex = -1;
		updateApiUrlPreview();
		if (customLatEl.value.trim() && customLonEl.value.trim()) {
			void load();
		}
	}

	function updateTzActiveItem(): void {
		const items = tzDropdownEl.querySelectorAll("li");
		items.forEach((li, i) => {
			li.classList.toggle("active", i === tzActiveIndex);
			if (i === tzActiveIndex) li.scrollIntoView({ block: "nearest" });
		});
	}

	function renderTzDropdown(): void {
		const q = customTzEl.value.trim().toLowerCase();
		tzMatches = (
			q
				? allTimezones.filter((tz) => tz.toLowerCase().includes(q))
				: allTimezones
		).slice(0, 15);
		if (
			!tzMatches.length ||
			(tzMatches.length === 1 && tzMatches[0] === customTzEl.value.trim())
		) {
			tzDropdownEl.hidden = true;
			tzActiveIndex = -1;
			return;
		}
		tzActiveIndex = q ? 0 : -1;
		tzDropdownEl.innerHTML = tzMatches
			.map(
				(tz, i) =>
					`<li class="${i === tzActiveIndex ? "active" : ""}">${tz}</li>`,
			)
			.join("");
		tzDropdownEl.hidden = false;
	}

	for (const el of [customLatEl, customLonEl]) {
		el.addEventListener("focus", () => el.select());
	}
	customTzEl.addEventListener("focus", () => {
		customTzEl.select();
		renderTzDropdown();
	});
	customTzEl.addEventListener("input", renderTzDropdown);
	customTzEl.addEventListener("keydown", (e) => {
		if (tzDropdownEl.hidden || !tzMatches.length) return;
		if (e.key === "ArrowDown") {
			e.preventDefault();
			tzActiveIndex = (tzActiveIndex + 1) % tzMatches.length;
			updateTzActiveItem();
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			tzActiveIndex = (tzActiveIndex - 1 + tzMatches.length) % tzMatches.length;
			updateTzActiveItem();
		} else if (e.key === "Enter" && tzActiveIndex >= 0) {
			e.preventDefault();
			selectTimezone(tzMatches[tzActiveIndex]);
		} else if (e.key === "Escape") {
			e.stopPropagation();
			tzDropdownEl.hidden = true;
			tzActiveIndex = -1;
		}
	});
	customTzEl.addEventListener("blur", () => {
		tzDropdownEl.hidden = true;
		tzActiveIndex = -1;
	});
	tzDropdownEl.addEventListener("mousedown", (e) => {
		const target = e.target as HTMLElement | null;
		if (target?.tagName === "LI" && target.textContent) {
			e.preventDefault();
			selectTimezone(target.textContent);
		}
	});

	restorePrefs();
	previousCity = cityEl.value;
	syncDateEmpty();
	syncOptionPlaceholders();
	syncZmanimDisabled();
	syncTzeisOptionLabel();
	void load();
}
