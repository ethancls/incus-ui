// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "vitest";
import { initials, tone } from "../../src/layout/avatar.tsx";

test("the generated avatar keeps one tint per account", () => {
	expect(tone("ada@example.org")).toBe(tone("ada@example.org"));
	const seeds = ["ada", "grace", "alan", "linus", "margaret", "barbara"];
	expect(new Set(seeds.map(tone)).size).toBeGreaterThan(1);
});

test("reads the initials of a name or an address", () => {
	expect(initials("Ethan")).toBe("E");
	expect(initials("Jean Dupont")).toBe("JD");
	expect(initials("Jean-Pierre de la Fontaine")).toBe("JF");
	expect(initials("jean.dupont@example.org")).toBe("J");
	expect(initials("e\u0301lodie  Öz")).toBe("ÉÖ");
	expect(initials("王小明")).toBe("王");
	expect(initials("  ")).toBe("");
	expect(initials()).toBe("");
});
