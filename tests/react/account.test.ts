// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "vitest";
import { initials } from "../../src/layout/account-menu.tsx";

test("the avatar takes initials from a name or an email, never from an identifier", () => {
	expect(initials("ada.lovelace@example.org")).toBe("AL");
	expect(initials("ada@example.org")).toBe("A");
	expect(initials("Émile Zola")).toBe("ÉZ");
	expect(initials("248289761001")).toBe("");
	expect(initials("9b2f6c1e-4a3d-4f0e-9c1b-7d5e2a8f1b34")).toBe("");
});
