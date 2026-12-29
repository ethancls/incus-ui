// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

/** One "key=value" per line. */
export const formatConfig = (config: Record<string, string> | null) =>
	Object.entries(config ?? {})
		.map(([key, value]) => `${key}=${value}`)
		.join("\n");

export function parseConfig(text: string): Record<string, string> {
	return Object.fromEntries(
		text
			.split("\n")
			.map((line) => line.trim())
			.filter(Boolean)
			.map((line) => {
				const at = line.indexOf("=");
				if (at < 1) throw new Error(`Expected key=value, got “${line}”.`);
				return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
			}),
	);
}
