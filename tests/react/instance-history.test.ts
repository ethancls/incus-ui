// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "vitest";
import { nameAfter } from "../../src/create/random-name.ts";
import { averageMinutes } from "../../src/instance/history.ts";

test("minutes average what was measured and keep what only the saved day knows", () => {
	const saved = [
		{ time: 0, memory: 5 },
		{ time: 60_000, memory: 1, disk: 7 },
	];
	expect(
		averageMinutes(saved, [
			{ time: 61_000, memory: 2 },
			{ time: 66_000, memory: 4, cpu: 10 },
		]),
	).toEqual([
		{ time: 0, memory: 5 },
		{ time: 60_000, memory: 3, cpu: 10, disk: 7 },
	]);
});

test("a made-up name starts with its owner", () => {
	expect(nameAfter("web")()).toMatch(/^web-[a-z]+-[a-z]+$/);
});
