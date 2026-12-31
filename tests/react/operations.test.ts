// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { create } from "../../src/create/api.ts";
import { changeState } from "../../src/instance/api.ts";

const answer = (metadata: unknown, operation?: string) =>
	Response.json({ type: "sync", status_code: 200, metadata, operation });
const accepted = () => answer({}, "/1.0/operations/42?project=lab");

let answers: (() => Response)[];
let asked: string[];

beforeEach(() => {
	vi.useFakeTimers();
	asked = [];
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string) => {
			asked.push(url);
			const next = answers.shift();
			if (!next) throw new Error("no answer left");
			return next();
		}),
	);
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

test("a state change longer than one wait is followed to its end", async () => {
	answers = [
		accepted,
		() => answer({ status_code: 103 }),
		() => answer({ status_code: 103 }),
		() => answer({ status_code: 200 }),
	];
	await changeState({ project: "lab", name: "web" }, "restart");
	expect(asked.slice(1)).toEqual(
		Array(3).fill("/1.0/operations/42/wait?timeout=30&project=lab"),
	);
});

test("a creation reports its progress while it waits", async () => {
	answers = [
		accepted,
		() =>
			answer({
				status_code: 103,
				metadata: { download_progress: "rootfs: 45% (12MB/s)" },
			}),
		() => answer({ status_code: 200, metadata: { name: "web" } }),
	];
	const report = vi.fn();
	expect(await create("/1.0/instances", {}, report)).toEqual({ name: "web" });
	expect(report).toHaveBeenLastCalledWith({
		label: "rootfs: 45% (12MB/s)",
		percent: 45,
	});
	expect(asked[1]).toBe("/1.0/operations/42/wait?timeout=1&project=lab");
});

test("a short cut does not turn a success into a failure", async () => {
	answers = [
		accepted,
		() => {
			throw new TypeError("Failed to fetch");
		},
		// Incus sends its headers first, so a cut can leave an empty answer.
		() => new Response(""),
		() => answer({ status_code: 200 }),
	];
	const done = create("/1.0/instances", {}, vi.fn());
	await vi.runAllTimersAsync();
	expect(await done).toEqual({});
});

test("the refusal of Incus is thrown as it is", async () => {
	answers = [
		accepted,
		() => answer({ status_code: 400, err: "No space left" }),
	];
	await expect(create("/1.0/instances", {}, vi.fn())).rejects.toThrow(
		"No space left",
	);
});
