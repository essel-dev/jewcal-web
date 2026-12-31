import {
	type CityLocation,
	DEFAULT_HADLOKAS,
	DEFAULT_TZEIS,
} from "./cities.ts";

export interface ApiUrlOptions {
	origin: string;
	jewishDate?: string;
	gregorianDate?: string;
	location?: CityLocation | null;
	israel?: boolean;
}

export function formatTime(
	iso: string | null | undefined,
	tz = "UTC",
	includeSeconds = false,
	hour12 = false,
): string | null {
	if (!iso) return null;
	const d = new Date(iso);
	return d.toLocaleTimeString(hour12 ? "en-US" : "en-GB", {
		hour: hour12 ? "numeric" : "2-digit",
		minute: "2-digit",
		...(includeSeconds ? { second: "2-digit" } : {}),
		hour12,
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
		if (
			location.hadlokas !== undefined &&
			location.hadlokas !== DEFAULT_HADLOKAS
		) {
			params.set("hadlokas_minutes", String(location.hadlokas));
		}
		if (location.tzeis !== undefined && location.tzeis !== DEFAULT_TZEIS) {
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
