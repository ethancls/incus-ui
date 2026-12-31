// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const css = readFileSync("src/styles.css", "utf8");
const tokens = (selector: string) =>
	[...css.matchAll(new RegExp(`^\\s*${selector} \\{([^}]*)\\}`, "gm"))].flatMap(
		([, body]) => [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)],
	);
const light = new Map(tokens(":root").map(([, name, value]) => [name, value]));
const dark = new Map([
	...light,
	...tokens("\\.dark").map(([, name, value]) => [name, value] as const),
]);

const resolve = (theme: Map<string, string>, name: string): string => {
	const value = theme.get(name) ?? "";
	const other = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
	return other ? resolve(theme, other) : value;
};
const luminance = (hex: string) => {
	const [r, g, b] = [1, 3, 5].map((at) => {
		const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
		return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
	const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
	return (high + 0.05) / (low + 0.05);
};

test.each([
	["light", light],
	["dark", dark],
])("terminal text is readable in the %s theme", (name, theme) => {
	const ground = resolve(theme, "--terminal");
	expect(ground).toMatch(/^#[0-9a-f]{6}$/);
	expect(ground).not.toBe(resolve(theme, "--background"));
	const foreground = resolve(theme, "--foreground");
	expect(contrast(foreground, ground)).toBeGreaterThan(7);
	expect(
		contrast(foreground, resolve(theme, "--terminal-selection")),
	).toBeGreaterThan(4.5);
	expect(contrast(resolve(theme, "--terminal-cursor"), ground)).toBeGreaterThan(
		3,
	);
	const palette = [...theme.keys()].filter((key) =>
		/^--terminal-(bright-)?(black|red|green|yellow|blue|magenta|cyan|white)$/.test(
			key,
		),
	);
	expect(palette).toHaveLength(16);
	for (const color of palette) {
		// Programs paint grounds with the black of a dark terminal.
		if (name === "dark" && color === "--terminal-black") continue;
		expect(
			contrast(resolve(theme, color), ground),
			color,
		).toBeGreaterThanOrEqual(4.5);
	}
});
