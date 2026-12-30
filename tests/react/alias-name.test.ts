// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "vitest";
import { finishAlias, typeAlias } from "../../src/resources/alias-name.ts";

test("an alias takes dashes for spaces and drops what Incus refuses", () => {
	expect(finishAlias(" ma debian  13 ")).toBe("ma-debian-13");
	expect(finishAlias("debian/13?*")).toBe("debian/13");
});

test("the caret stays where a space was typed", () => {
	const input = document.createElement("input");
	input.value = "ma debian";
	input.setSelectionRange(3, 3);
	expect(typeAlias(input)).toBe("ma-debian");
	expect(input.selectionStart).toBe(3);
});
