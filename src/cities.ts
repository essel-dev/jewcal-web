export interface CityLocation {
	lat: number | string;
	lon: number | string;
	tz: string;
	israel: boolean;
	hadlokas?: number;
	tzeis?: number;
	useStars?: boolean;
}

export const DEFAULT_CITY = "jerusalem";
export const DEFAULT_HADLOKAS = 18;
export const DEFAULT_TZEIS = 72;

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
