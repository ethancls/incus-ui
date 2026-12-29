// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "vitest";
import { dots } from "../../src/layout/avatar.tsx";

test("the generated avatar is stable for one account and differs between two", () => {
	expect(dots("ada@example.org")).toEqual(dots("ada@example.org"));
	expect(dots("ada@example.org")).not.toEqual(dots("grace@example.org"));
});
