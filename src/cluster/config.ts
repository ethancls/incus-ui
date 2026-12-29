import { translate } from "@/i18n";
// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

/** One "key=value" per line. */
export const formatConfig = (config: Record<string, string> | null) =>
	Object.entries(config ?? {})
		.map(([key, value]) => `${key}=${value}`)
		.join("\n");

export function sameStrings(a: readonly string[], b: readonly string[]) {
	return a.length === b.length && a.every((value) => b.includes(value));
}

export function sameConfig(
	a: Record<string, string>,
	b: Record<string, string>,
) {
	const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
	return [...keys].every((key) => (a[key] ?? "") === (b[key] ?? ""));
}

export function parseConfig(text: string): Record<string, string> {
	return Object.fromEntries(
		text
			.split("\n")
			.map((line) => line.trim())
			.filter(Boolean)
			.map((line) => {
				const at = line.indexOf("=");
				if (at < 1)
					throw new Error(
						translate("Expected key=value, got “{line}”.", { line: line }),
					);
				return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
			}),
	);
}
