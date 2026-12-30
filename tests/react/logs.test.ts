// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "vitest";
import { parseLine } from "@/activity/logs-api";

test("reads the pairs Incus writes before a message", () => {
	expect(
		parseLine('context-err="No \\"vm\\" here" level="error" Failed a="b"'),
	).toEqual({
		values: { "context-err": 'No "vm" here', level: "error" },
		message: 'Failed a="b"',
	});
});
