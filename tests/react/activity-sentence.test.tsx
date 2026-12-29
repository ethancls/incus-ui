// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { buildEntries } from "../../src/activity/entries.ts";
import { Sentence } from "../../src/activity/sentence.tsx";

afterEach(cleanup);

const time = "2026-03-10T10:00:00Z";
const event = {
	id: 1,
	type: "lifecycle" as const,
	time: Date.parse(time),
	message: "warning-acknowledged",
	source: "/1.0/warnings",
	requestor: { username: "ada" },
	raw: {},
};

const text = (entries: ReturnType<typeof buildEntries>) =>
	render(
		entries.map((entry) => (
			<Sentence key={entry.key} entry={entry} names={{}} />
		)),
	).container.textContent;

test("says an author is deduced only when Incus did not give it", () => {
	expect(text(buildEntries({ events: [event] }))).not.toContain("(deduced)");
	cleanup();
	const operation = {
		id: "op",
		created_at: time,
		updated_at: time,
		status: "Success",
		status_code: 200,
		resources: { warnings: ["/1.0/warnings"] },
	};
	expect(
		text(buildEntries({ operations: [operation], events: [event] })),
	).toContain("ada (deduced)");
});
