// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useSyncExternalStore } from "react";

export type ThemeChoice = "light" | "dark" | "system";
const storageKey = "incus-ui:theme:v1";
const system = () => window.matchMedia("(prefers-color-scheme: dark)");

function currentTheme(): ThemeChoice {
	try {
		const saved = localStorage.getItem(storageKey);
		return saved === "light" || saved === "dark" ? saved : "system";
	} catch {
		return "system";
	}
}

export function applyTheme(): void {
	const theme = currentTheme();
	document.documentElement.classList.toggle(
		"dark",
		theme === "dark" || (theme === "system" && system().matches),
	);
}

const listeners = new Set<() => void>();
const update = () => {
	applyTheme();
	for (const listener of listeners) listener();
};

function subscribe(listener: () => void) {
	const preference = system();
	if (!listeners.size) {
		preference.addEventListener("change", update);
		window.addEventListener("storage", update);
	}
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
		if (listeners.size) return;
		preference.removeEventListener("change", update);
		window.removeEventListener("storage", update);
	};
}

export function setTheme(theme: ThemeChoice): void {
	try {
		if (theme === "system") localStorage.removeItem(storageKey);
		else localStorage.setItem(storageKey, theme);
	} catch {
		// Without storage the system preference stays in charge.
	}
	update();
}

export const useTheme = () => useSyncExternalStore(subscribe, currentTheme);
