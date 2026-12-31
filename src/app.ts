import {
	CITIES,
	type CityLocation,
	DEFAULT_CITY,
	DEFAULT_HADLOKAS,
	DEFAULT_TZEIS,
} from "./cities.ts";
import {
	type ApiUrlOptions,
	buildApiUrl,
	findNextZmanIndex,
	formatTime,
	isAfterNightfall,
	isAppMode,
	resolveKeyboardShortcut,
	type ShortcutAction,
	shiftIsoDate,
} from "./helpers.ts";
import {
	type CustomOptions,
	clearPrefs,
	loadCustomOptions,
	loadPrefs,
	loadTheme,
	loadTimeFormat,
	type SavedPrefs,
	saveCustomOptions,
	saveTheme,
	saveTimeFormat,
	savePrefs as storePrefs,
	type TimeFormat,
} from "./storage.ts";
import { initTheme } from "./theme.ts";
import { initTimezonePicker } from "./timezone.ts";
import { buildShareQuery, parseUrlState, type UrlState } from "./url-state.ts";

export {
	type ApiUrlOptions,
	buildApiUrl,
	buildShareQuery,
	CITIES,
	type CityLocation,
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
	type ShortcutAction,
	saveCustomOptions,
	saveTheme,
	saveTimeFormat,
	shiftIsoDate,
	storePrefs,
	type TimeFormat,
	type UrlState,
};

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
	const timeFormatEl = $<HTMLSelectElement>("time-format");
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
	let previousCity = DEFAULT_CITY;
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

	function applyUrlState(state: UrlState): void {
		const city = state.city ?? DEFAULT_CITY;
		cityEl.value = city;
		if (city !== "custom") applyPresetOptions(city);
		if (state.lat) customLatEl.value = state.lat;
		if (state.lon) customLonEl.value = state.lon;
		if (state.tz) customTzEl.value = state.tz;
		if (state.hadlokas) customHadlokasEl.value = state.hadlokas;
		if (state.tzeis) customTzeisEl.value = state.tzeis;
		if (typeof state.israel === "boolean")
			customIsraelEl.checked = state.israel;
		if (state.nightfall) customStarsEl.value = state.nightfall;
		if (state.jewishDate) {
			const parts = state.jewishDate.split("-");
			if (parts.length === 3) {
				jewishYearEl.value = parts[0];
				jewishMonthEl.value = parts[1];
				jewishDayEl.value = parts[2];
				syncMonthEmpty();
			}
		} else if (state.date) {
			dateInputEl.value = state.date;
		}
		customFieldsEl.classList.toggle("open", cityEl.value === "custom");
	}

	function syncUrl(): void {
		const qs = buildShareQuery(
			{
				city: cityEl.value,
				date: dateInputEl.value || undefined,
				jewishDate: getJewishDateValue() || undefined,
				lat: customLatEl.value.trim() || undefined,
				lon: customLonEl.value.trim() || undefined,
				tz: customTzEl.value.trim() || undefined,
				israel: customIsraelEl.checked,
				hadlokas: customHadlokasEl.value.trim() || undefined,
				tzeis: customTzeisEl.value.trim() || undefined,
				nightfall: customStarsEl.value === "minutes" ? "minutes" : "stars",
			},
			window.location.search,
		);
		const nextUrl = `${window.location.pathname}${qs}`;
		if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
			window.history.replaceState(null, "", nextUrl);
		}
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

	async function load(
		useLastValidOnError = false,
		persist = true,
	): Promise<void> {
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
				if (persist) savePrefs();
				syncUrl();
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
			const use12h = timeFormatEl.value === "12h";
			if (loc?.tz) {
				const tzLabel = loc.tz.replaceAll("_", " ");
				if (isLiveToday || jd.gregorian_date === todayInTz) {
					const nowInTz = formatTime(
						new Date().toISOString(),
						loc.tz,
						false,
						use12h,
					);
					subParts.push(nowInTz ? `${tzLabel} (${nowInTz})` : tzLabel);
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
						const full = formatTime(v, tz, true, use12h) ?? "";
						const match = /^(\d{1,2}:\d{2})(:\d{2})(.*)$/.exec(full);
						const timeHtml = match
							? `${match[1]}<span class="zman-sec">${match[2]}${match[3]}</span>`
							: full;
						return `
            <div class="zman${nextClass}"${titleAttr}>
              <div class="zman-label"><span>${label}</span>${nextTag}</div>
              <div class="zman-time">${timeHtml}</div>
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
		previousCity = DEFAULT_CITY;
		cityEl.value = DEFAULT_CITY;
		customLatEl.value = "";
		customLonEl.value = "";
		customTzEl.value = "";
		applyPresetOptions(DEFAULT_CITY);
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
	document.querySelector(".brand-title")?.addEventListener("click", (e) => {
		const me = e as MouseEvent;
		if (me.metaKey || me.ctrlKey || me.shiftKey || me.altKey || me.button !== 0)
			return;
		e.preventDefault();
		goToToday();
	});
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
	timeFormatEl.addEventListener("change", () => {
		saveTimeFormat(timeFormatEl.value as TimeFormat);
		void load(true, false);
	});
	$("copy-btn").addEventListener("click", async () => {
		await navigator.clipboard.writeText($("api-url").textContent || "");
		$("copy-btn").textContent = "Copied!";
		setTimeout(() => {
			$("copy-btn").textContent = "Copy";
		}, 1500);
	});

	initTheme($("theme-btn"));

	if (isAppMode(window.location.hostname, window.location.search)) {
		document.documentElement.classList.add("app-mode");
	}

	for (const el of [customLatEl, customLonEl]) {
		el.addEventListener("focus", () => el.select());
	}
	initTimezonePicker(customTzEl, $("tz-dropdown"), () => {
		updateApiUrlPreview();
		if (customLatEl.value.trim() && customLonEl.value.trim()) {
			void load();
		}
	});

	timeFormatEl.value = loadTimeFormat();
	const initialUrlState = parseUrlState(window.location.search);
	if (initialUrlState) {
		applyUrlState(initialUrlState);
	} else {
		restorePrefs();
	}
	previousCity = cityEl.value;
	syncDateEmpty();
	syncOptionPlaceholders();
	syncZmanimDisabled();
	syncTzeisOptionLabel();
	void load(false, !initialUrlState);
}
