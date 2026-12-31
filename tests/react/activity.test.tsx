// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "vitest";
import type { Operation } from "../../src/activity/api.ts";
import {
	buildEntries,
	byDay,
	stackRoutine,
} from "../../src/activity/entries.ts";
import { parseAction } from "../../src/activity/sentence.tsx";
import type { LiveEvent } from "../../src/activity/stream.ts";

const start = Date.parse("2026-03-10T10:00:00Z");

const operation: Operation = {
	id: "op",
	description: "Starting instance",
	created_at: new Date(start).toISOString(),
	updated_at: new Date(start + 2000).toISOString(),
	status: "Success",
	status_code: 200,
	resources: { instances: ["/1.0/instances/web"] },
	project: "default",
};

const event = (id: number, change: Partial<LiveEvent>): LiveEvent => ({
	id,
	type: "lifecycle",
	time: start + 1500,
	project: "default",
	message: "instance-started",
	source: "/1.0/instances/web",
	requestor: { username: "ada" },
	raw: {},
	...change,
});

test("gives an operation the event and author Incus recorded for it", () => {
	const entries = buildEntries({
		operations: [operation],
		events: [event(1, {})],
	});
	expect(entries).toHaveLength(1);
	expect(entries[0]).toMatchObject({
		kind: "operation",
		state: "done",
		requestor: { username: "ada" },
	});
});

test("leaves unrelated events on their own and the author unsaid", () => {
	const entries = buildEntries({
		operations: [operation],
		events: [
			event(1, { source: "/1.0/instances/website" }),
			event(2, { project: "other" }),
			event(3, { time: start + 60_000 }),
		],
	});
	expect(entries.map(({ kind }) => kind).sort()).toEqual([
		"change",
		"change",
		"change",
		"operation",
	]);
	expect(entries.find(({ kind }) => kind === "operation")).not.toHaveProperty(
		"requestor.username",
	);
});

test("names nobody when matching events disagree", () => {
	const [entry] = buildEntries({
		operations: [operation],
		events: [event(1, {}), event(2, { requestor: { username: "grace" } })],
	});
	expect(entry?.kind === "operation" && entry.requestor).toBeUndefined();
});

test("groups by local day and reads actions", () => {
	const entries = buildEntries({
		events: [event(1, {}), event(2, { time: start - 48 * 3_600_000 })],
	});
	expect(byDay(entries)).toHaveLength(2);
	expect(parseAction("instance-snapshot-created")).toEqual({
		object: "instance-snapshot",
		verb: "created",
	});
	expect(parseAction("instance-exec")?.verb).toBe("exec");
	expect(parseAction("something-new")).toBeUndefined();
});

test("stacks only what Incus does for itself without trouble", () => {
	const routine = (id: string, minute: number, change = {}): Operation => ({
		...operation,
		id,
		resources: null,
		created_at: new Date(start + minute * 60_000).toISOString(),
		...change,
	});
	const stacks = stackRoutine(
		buildEntries({
			operations: [
				routine("a", 5),
				routine("b", 4),
				routine("c", 3, { status_code: 400 }),
				routine("d", 2),
				operation,
			],
		}),
	);
	expect(stacks.map((stack) => stack.map(({ key }) => key))).toEqual([
		["operation:a", "operation:b"],
		["operation:c"],
		["operation:d"],
		["operation:op"],
	]);
});
