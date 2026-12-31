// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "vitest";
import { powerActionsFor } from "../../src/monitoring/instance-actions.tsx";

const actions = (status: string) =>
	powerActionsFor({ status } as never).map(({ action }) => action);

test("a frozen instance resumes instead of starting", () => {
	expect(actions("Running")).toEqual(["restart", "stop"]);
	expect(actions("Frozen")).toEqual(["unfreeze", "stop"]);
	expect(actions("Stopped")).toEqual(["start"]);
	expect(actions("Error")).toEqual(["start"]);
});
