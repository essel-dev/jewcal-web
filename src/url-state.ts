import {
	CITIES,
	DEFAULT_CITY,
	DEFAULT_HADLOKAS,
	DEFAULT_TZEIS,
} from "./cities.ts";

export interface UrlState {
	city?: string;
	date?: string;
	jewishDate?: string;
	lat?: string;
	lon?: string;
	tz?: string;
	israel?: boolean;
	hadlokas?: string;
	tzeis?: string;
	nightfall?: "stars" | "minutes";
}

export function parseUrlState(search: string): UrlState | null {
	const params = new URLSearchParams(search);
	const city = params.get("city") ?? undefined;
	const date = params.get("date") ?? undefined;
	const jewishDate = params.get("jewish_date") ?? undefined;
	const lat = params.get("lat") ?? undefined;
	const lon = params.get("lon") ?? undefined;
	const tz = params.get("tz") ?? undefined;
	const israelRaw = params.get("israel");
	const hadlokas = params.get("hadlokas") ?? undefined;
	const tzeis = params.get("tzeis") ?? undefined;
	const nightfallRaw = params.get("nightfall");

	const hasAny =
		city !== undefined ||
		date !== undefined ||
		jewishDate !== undefined ||
		lat !== undefined ||
		lon !== undefined ||
		tz !== undefined ||
		israelRaw !== null ||
		hadlokas !== undefined ||
		tzeis !== undefined ||
		nightfallRaw !== null;
	if (!hasAny) return null;

	const state: UrlState = {};
	if (city && (city in CITIES || city === "custom")) {
		state.city = city;
	} else if (lat && lon) {
		state.city = "custom";
	}
	if (date) state.date = date;
	if (jewishDate) state.jewishDate = jewishDate;
	if (lat) state.lat = lat;
	if (lon) state.lon = lon;
	if (tz) state.tz = tz;
	if (israelRaw === "true" || israelRaw === "false") {
		state.israel = israelRaw === "true";
	}
	if (hadlokas) state.hadlokas = hadlokas;
	if (tzeis) state.tzeis = tzeis;
	if (nightfallRaw === "stars" || nightfallRaw === "minutes") {
		state.nightfall = nightfallRaw;
	}
	return state;
}

export function buildShareQuery(state: UrlState, existingSearch = ""): string {
	const params = new URLSearchParams();
	const mode = new URLSearchParams(existingSearch).get("mode");
	if (mode) params.set("mode", mode);

	const city = state.city || DEFAULT_CITY;
	const preset = CITIES[city];

	if (city === "custom") {
		if (state.lat) params.set("lat", state.lat);
		if (state.lon) params.set("lon", state.lon);
		if (state.tz) params.set("tz", state.tz);
	} else if (city !== DEFAULT_CITY) {
		params.set("city", city);
	}

	if (state.jewishDate) {
		params.set("jewish_date", state.jewishDate);
	} else if (state.date) {
		params.set("date", state.date);
	}

	const defaultIsrael = preset ? preset.israel : false;
	if (state.israel !== undefined && state.israel !== defaultIsrael) {
		params.set("israel", String(state.israel));
	}

	if (city !== "none") {
		const defaultHadlokas = String(preset?.hadlokas ?? DEFAULT_HADLOKAS);
		if (state.hadlokas && state.hadlokas !== defaultHadlokas) {
			params.set("hadlokas", state.hadlokas);
		}
		const defaultTzeis = String(preset?.tzeis ?? DEFAULT_TZEIS);
		if (state.tzeis && state.tzeis !== defaultTzeis) {
			params.set("tzeis", state.tzeis);
		}
		if (state.nightfall === "minutes") {
			params.set("nightfall", "minutes");
		}
	}

	const qs = params.toString();
	return qs ? `?${qs}` : "";
}
