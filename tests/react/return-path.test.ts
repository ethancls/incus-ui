// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "vitest";
import { safeReturn } from "../../src/auth/session.ts";

test("a sign-in return address stays inside the UI", () => {
	expect(safeReturn("/instances?project=a#logs")).toBe(
		"/instances?project=a#logs",
	);
	for (const value of [
		undefined,
		"instances",
		"https://evil.example",
		"//evil.example",
		"/\\evil.example",
		"/../1.0",
		"/%2e%2e/1.0",
		"/x/..//evil.example",
		"/auth",
		"/auth/tls",
	])
		expect(safeReturn(value)).toBe("/");
});
