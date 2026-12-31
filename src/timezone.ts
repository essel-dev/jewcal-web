export function initTimezonePicker(
	inputEl: HTMLInputElement,
	dropdownEl: HTMLElement,
	onSelect: () => void,
): void {
	const allTimezones =
		typeof Intl.supportedValuesOf === "function"
			? Intl.supportedValuesOf("timeZone")
			: [];
	let matches: string[] = [];
	let activeIndex = -1;

	function selectTimezone(tz: string): void {
		inputEl.value = tz;
		dropdownEl.hidden = true;
		activeIndex = -1;
		onSelect();
	}

	function updateActiveItem(): void {
		const items = dropdownEl.querySelectorAll("li");
		items.forEach((li, i) => {
			li.classList.toggle("active", i === activeIndex);
			if (i === activeIndex) li.scrollIntoView({ block: "nearest" });
		});
	}

	function renderDropdown(): void {
		const q = inputEl.value.trim().toLowerCase();
		matches = (
			q
				? allTimezones.filter((tz) => tz.toLowerCase().includes(q))
				: allTimezones
		).slice(0, 15);
		if (
			!matches.length ||
			(matches.length === 1 && matches[0] === inputEl.value.trim())
		) {
			dropdownEl.hidden = true;
			activeIndex = -1;
			return;
		}
		activeIndex = q ? 0 : -1;
		dropdownEl.innerHTML = matches
			.map(
				(tz, i) =>
					`<li class="${i === activeIndex ? "active" : ""}">${tz}</li>`,
			)
			.join("");
		dropdownEl.hidden = false;
	}

	inputEl.addEventListener("focus", () => {
		inputEl.select();
		renderDropdown();
	});
	inputEl.addEventListener("input", renderDropdown);
	inputEl.addEventListener("keydown", (e) => {
		if (dropdownEl.hidden || !matches.length) return;
		if (e.key === "ArrowDown") {
			e.preventDefault();
			activeIndex = (activeIndex + 1) % matches.length;
			updateActiveItem();
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			activeIndex = (activeIndex - 1 + matches.length) % matches.length;
			updateActiveItem();
		} else if (e.key === "Enter" && activeIndex >= 0) {
			e.preventDefault();
			selectTimezone(matches[activeIndex]);
		} else if (e.key === "Escape") {
			e.stopPropagation();
			dropdownEl.hidden = true;
			activeIndex = -1;
		}
	});
	inputEl.addEventListener("blur", () => {
		dropdownEl.hidden = true;
		activeIndex = -1;
	});
	dropdownEl.addEventListener("mousedown", (e) => {
		const target = e.target as HTMLElement | null;
		if (target?.tagName === "LI" && target.textContent) {
			e.preventDefault();
			selectTimezone(target.textContent);
		}
	});
}
