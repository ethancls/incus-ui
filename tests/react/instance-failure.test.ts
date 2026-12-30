// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { expect, test } from "vitest";
import type { Operation } from "../../src/activity/api.ts";
import { lastFailure } from "../../src/instance/failure.tsx";

const web = { project: "default", name: "web", status: "Stopped" };

const operation = (minute: number, given: Partial<Operation>): Operation => ({
	id: String(minute),
	class: "task",
	description: "Starting instance",
	created_at: `2026-12-30T10:${minute}:00Z`,
	updated_at: `2026-12-30T10:${minute}:05Z`,
	status: "Failure",
	status_code: 400,
	err: "No such device",
	resources: { instances: ["/1.0/instances/web"] },
	project: "default",
	...given,
});

test("a failed start stays until something works", () => {
	const failed = operation(10, {});
	expect(lastFailure([failed], web)?.err).toBe("No such device");
	expect(
		lastFailure([operation(11, { status_code: 200 }), failed], web),
	).toBeUndefined();
	expect(
		lastFailure([failed], { ...web, last_used_at: "2026-12-30T11:00:00Z" }),
	).toBeUndefined();
	expect(
		lastFailure([failed], { ...web, last_used_at: "1970-01-01T00:00:00Z" }),
	).toBe(failed);
});

test("an instance in error keeps its last failure", () => {
	const failed = operation(10, {});
	expect(
		lastFailure([operation(11, { status_code: 200 }), failed], {
			...web,
			status: "Error",
		}),
	).toBe(failed);
});

test("sessions, cancelled work and other instances do not count", () => {
	const others = [
		operation(10, { class: "websocket" }),
		operation(11, { status_code: 401 }),
		operation(12, { resources: { instances: ["/1.0/instances/web2"] } }),
		operation(13, {
			resources: { instances: ["/1.0/instances/web?project=shop"] },
		}),
		operation(14, { resources: null }),
	];
	expect(lastFailure(others, web)).toBeUndefined();
	expect(lastFailure(others, { ...web, project: "shop" })?.id).toBe("13");
});
