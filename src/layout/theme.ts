// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useSyncExternalStore } from "react";
import {
	getPreference,
	rereadPreference,
	setPreference,
	watchPreferences,
} from "./preferences";

export type ThemeChoice = "light" | "dark" | "system";
const legacyKey = "incus-ui:theme:v1";
/** Tells the other windows of the interface that the theme was changed. */
const CHANNEL = "incus-ui:theme";
const system = () => window.matchMedia("(prefers-color-scheme: dark)");

// Earlier versions kept the theme in localStorage.
try {
	const saved = localStorage.getItem(legacyKey);
	if (
		(saved === "light" || saved === "dark") &&
		getPreference("theme") === undefined
	) {
		setPreference("theme", saved);
		localStorage.removeItem(legacyKey);
	}
} catch {
	// Without storage the system preference stays in charge.
}

export function currentTheme(): ThemeChoice {
	const saved = getPreference("theme");
	return saved === "light" || saved === "dark" ? saved : "system";
}

export function applyTheme(): void {
	const theme = currentTheme();
	document.documentElement.classList.toggle(
		"dark",
		theme === "dark" || (theme === "system" && system().matches),
	);
}

function subscribe(listener: () => void) {
	const preference = system();
	const update = () => {
		applyTheme();
		listener();
	};
	preference.addEventListener("change", update);
	const stop = watchPreferences(update);
	const others = new BroadcastChannel(CHANNEL);
	others.onmessage = () => rereadPreference("theme");
	return () => {
		others.close();
		preference.removeEventListener("change", update);
		stop();
	};
}

export function setTheme(theme: ThemeChoice): void {
	setPreference("theme", theme === "system" ? undefined : theme);
	applyTheme();
	const others = new BroadcastChannel(CHANNEL);
	others.postMessage(null);
	others.close();
}

export const useTheme = () => useSyncExternalStore(subscribe, currentTheme);
