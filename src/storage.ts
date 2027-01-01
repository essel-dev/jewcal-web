/** localStorage helpers for JewCal preferences, custom options, and theme. */

export type ThemeMode = "system" | "light" | "dark";
export type TimeFormat = "24h" | "12h";

export interface SavedPrefs {
	city?: string;
	lat?: string;
	lon?: string;
	tz?: string;
	hadlokas?: string;
	tzeis?: string;
	israel?: boolean;
	stars?: boolean;
}

export interface CustomOptions {
	hadlokas: string;
	tzeis: string;
	israel: boolean;
	stars: string;
}

const PREFS_KEY = "jewcal-prefs";
const CUSTOM_OPTIONS_KEY = "jewcal-custom-options";
const THEME_KEY = "jewcal-theme";
const TIME_FORMAT_KEY = "jewcal-time-format";

function safeGet(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function safeSet(key: string, value: string): void {
	try {
		localStorage.setItem(key, value);
	} catch {
		// Ignore storage quota or privacy-mode errors.
	}
}

function safeRemove(key: string): void {
	try {
		localStorage.removeItem(key);
	} catch {
		// Ignore storage errors.
	}
}

export function loadPrefs(): SavedPrefs | null {
	const raw = safeGet(PREFS_KEY);
	if (!raw) return null;
	try {
		return JSON.parse(raw) as SavedPrefs | null;
	} catch {
		return null;
	}
}

export function savePrefs(prefs: SavedPrefs): void {
	safeSet(PREFS_KEY, JSON.stringify(prefs));
}

export function clearPrefs(): void {
	safeRemove(PREFS_KEY);
	safeRemove(CUSTOM_OPTIONS_KEY);
}

export function loadCustomOptions(): CustomOptions | null {
	const raw = safeGet(CUSTOM_OPTIONS_KEY);
	if (!raw) return null;
	try {
		return JSON.parse(raw) as CustomOptions | null;
	} catch {
		return null;
	}
}

export function saveCustomOptions(options: CustomOptions): void {
	safeSet(CUSTOM_OPTIONS_KEY, JSON.stringify(options));
}

export function loadTheme(fallback: ThemeMode = "system"): ThemeMode {
	const raw = safeGet(THEME_KEY);
	if (raw === "system" || raw === "light" || raw === "dark") {
		return raw;
	}
	return fallback;
}

export function saveTheme(mode: ThemeMode): void {
	safeSet(THEME_KEY, mode);
}

export function loadTimeFormat(fallback: TimeFormat = "24h"): TimeFormat {
	const raw = safeGet(TIME_FORMAT_KEY);
	if (raw === "24h" || raw === "12h") return raw;
	return fallback;
}

export function saveTimeFormat(fmt: TimeFormat): void {
	safeSet(TIME_FORMAT_KEY, fmt);
}
