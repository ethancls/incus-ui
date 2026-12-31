// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useSyncExternalStore } from "react";

/** Interface choices such as theme, sidebar and filters, kept in one cookie. */
const name = "incus_ui";
const maxAge = 365 * 24 * 60 * 60;

function decode(): Record<string, string> {
	if (typeof document === "undefined") return {};
	const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
	if (!match) return {};
	try {
		const value: unknown = JSON.parse(
			decodeURIComponent(match[1] ?? "") || "{}",
		);
		if (!value || typeof value !== "object" || Array.isArray(value)) return {};
		return Object.fromEntries(
			Object.entries(value).filter(([, item]) => typeof item === "string"),
		) as Record<string, string>;
	} catch {
		return {};
	}
}

let values = decode();
const listeners = new Set<() => void>();

function store() {
	const secure = location.protocol === "https:" ? "; Secure" : "";
	// biome-ignore lint/suspicious/noDocumentCookie: Chosen storage for interface preferences.
	document.cookie = `${name}=${encodeURIComponent(JSON.stringify(values))}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
	for (const listener of listeners) listener();
}

export function getPreference(key: string): string | undefined {
	return values[key];
}

export function setPreference(key: string, value: string | undefined): void {
	if (value === undefined) {
		if (!(key in values)) return;
		delete values[key];
	} else {
		if (values[key] === value) return;
		values[key] = value;
	}
	values = { ...values };
	store();
}

/** Takes over what another window chose, without writing anything back. */
export function rereadPreference(key: string): void {
	const { [key]: value, ...others } = { ...values, [key]: decode()[key] };
	values = value === undefined ? others : { ...others, [key]: value };
	for (const listener of listeners) listener();
}

export function watchPreferences(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/** Reads a preference; a missing or unexpected value falls back to the default. */
export function usePreference<T extends string>(
	key: string,
	fallback: T,
	allowed?: readonly T[],
): [T, (value: T) => void] {
	const value = useSyncExternalStore(watchPreferences, () => {
		const saved = values[key];
		return saved !== undefined &&
			(!allowed || (allowed as readonly string[]).includes(saved))
			? (saved as T)
			: fallback;
	});
	return [
		value,
		(next: T) => setPreference(key, next === fallback ? undefined : next),
	];
}
