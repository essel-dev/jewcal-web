import { loadTheme, saveTheme, type ThemeMode } from "./storage.ts";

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

export function initTheme(themeBtn: HTMLElement): void {
	function applyTheme(mode: ThemeMode): void {
		if (mode === "system") {
			document.documentElement.removeAttribute("data-theme");
		} else {
			document.documentElement.setAttribute("data-theme", mode);
		}
		themeBtn.innerHTML = `${THEME_ICONS[mode]}<span>${THEME_LABELS[mode]}</span>`;
		saveTheme(mode);
	}

	const savedTheme = loadTheme();
	applyTheme(THEMES.includes(savedTheme) ? savedTheme : "system");
	themeBtn.addEventListener("click", () => {
		const osIsLight = window.matchMedia(
			"(prefers-color-scheme: light)",
		).matches;
		const cycle: ThemeMode[] = osIsLight
			? ["system", "dark", "light"]
			: ["system", "light", "dark"];
		const cur = loadTheme();
		applyTheme(cycle[(cycle.indexOf(cur) + 1) % cycle.length]);
	});
}
