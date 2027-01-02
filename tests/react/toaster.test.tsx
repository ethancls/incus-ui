// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const link = vi.hoisted(() => {
	const listeners = new Set<() => void>();
	let snapshot: Record<string, unknown> = { phase: "ready" };
	return {
		set(next: Record<string, unknown>) {
			snapshot = next;
			for (const listener of listeners) listener();
		},
		client: {
			subscribe(listener: () => void) {
				listeners.add(listener);
				return () => listeners.delete(listener);
			},
			connectionSnapshot: () => snapshot,
			upgrade: vi.fn(),
		},
	};
});
vi.mock("virtual:incus-client", () => ({ client: link.client }));
vi.mock("../../src/monitoring/monitor.ts", async (original) => ({
	...(await original<object>()),
	useMonitor: () => ({ refresh: () => {}, history: [] }),
}));

import { Actions } from "../../src/instance/actions.tsx";
import { ConnectionStatus } from "../../src/layout/connection-status.tsx";
import {
	clearReadError,
	reportReadError,
} from "../../src/layout/read-errors.ts";
import {
	dismiss,
	notify,
	notifyFailure,
	notifyFailures,
	toasts,
} from "../../src/layout/toast.ts";
import { Toaster } from "../../src/layout/toaster.tsx";
import { Refused } from "../../src/monitoring/api.ts";

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	act(() => dismiss(undefined as never));
	cleanup();
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

const cards = () => [...document.querySelectorAll<HTMLElement>(".toast")];
const live = () =>
	cards().filter((card) => !card.hasAttribute("data-ending-style"));
const inSight = () =>
	live()
		.filter((card) => !card.hasAttribute("data-waiting"))
		.map((card) => card.querySelector(".toast-title")?.textContent);
const wait = (ms: number) =>
	act(async () => {
		await vi.advanceTimersByTimeAsync(ms);
	});

test("good news leaves by itself, a failure waits to be closed", async () => {
	render(<Toaster />);
	act(() => {
		notify("success", { title: "Saved" });
		notifyFailure("Could not stop nixos", new Error("still busy"));
	});
	expect(inSight()).toEqual(["Could not stop nixos", "Saved"]);
	await wait(5100);
	expect(inSight()).toEqual(["Could not stop nixos"]);
	await wait(60_000);
	expect(inSight()).toEqual(["Could not stop nixos"]);
	const [card] = live();
	expect(card?.dataset.tone).toBe("error");
	expect(card?.textContent).toContain("still busy");
	expect(document.querySelector("[role=dialog], [aria-modal=true]")).toBeNull();
	fireEvent.click(within(card as HTMLElement).getByLabelText("Close"));
	await wait(500);
	expect(inSight()).toEqual([]);
});

test("the same message is counted, not repeated", () => {
	render(<Toaster />);
	act(() => {
		for (let index = 0; index < 3; index++)
			notifyFailure("Could not stop nixos", new Error("still busy"));
	});
	expect(live()).toHaveLength(1);
	expect(document.querySelector(".toast-count")?.textContent).toBe("3");
});

test("three are in sight, work under way is always one of them, and the rest come back", async () => {
	render(<Toaster />);
	act(() => {
		toasts.add({ title: "Sending", type: "loading" });
		for (const name of ["a", "b", "c"])
			notifyFailure(`Could not stop ${name}`, new Error("no"));
	});
	expect(inSight()).toEqual([
		"Could not stop c",
		"Could not stop b",
		"Sending",
	]);
	fireEvent.click(within(live()[0] as HTMLElement).getByLabelText("Close"));
	await wait(500);
	expect(inSight()).toEqual([
		"Could not stop b",
		"Could not stop a",
		"Sending",
	]);
});

test("a refusal is a warning in plain words, whatever Incus answered", () => {
	render(<Toaster />);
	act(() => {
		notifyFailure("Could not stop nixos", new Refused("Forbidden"));
	});
	const [card] = live();
	expect(card?.dataset.tone).toBe("warning");
	expect(card?.textContent).toContain("Your account does not have this right.");
});

test("a batch gives one toast that names what failed, by reason", () => {
	render(<Toaster />);
	act(() => {
		notifyFailures(
			"Could not delete {name}",
			"Could not delete {length} items",
			[
				{ name: "a", cause: new Error("in use") },
				{ name: "b", cause: new Error("in use") },
				{ name: "c", cause: new Error("locked") },
			],
		);
	});
	expect(inSight()).toEqual(["Could not delete 3 items"]);
	expect(document.querySelector(".toast-detail")?.textContent).toBe(
		"a, b: in use\nc: locked",
	);
});

test("one toast follows the connection in place and leaves when it is back", async () => {
	render(
		<Toaster>
			<ConnectionStatus />
		</Toaster>,
	);
	expect(live()).toHaveLength(0);
	const retry = vi.fn();
	const report = (message: string, stale: boolean) =>
		act(() => reportReadError({ id: "page", message, stale, retry }));
	report("no answer", true);
	report("no answer", true);
	expect(inSight()).toEqual(["Incus stopped responding"]);
	const [card] = live();
	expect(within(card as HTMLElement).queryByLabelText("Close")).toBeNull();
	fireEvent.click(
		within(card as HTMLElement).getByRole("button", {
			name: "Try again",
			hidden: true,
		}),
	);
	expect(retry).toHaveBeenCalledTimes(1);
	act(() => link.set({ phase: "interrupted", error: "socket closed" }));
	expect(inSight()).toEqual(["Connection lost"]);
	expect(live()).toEqual([card]);
	await wait(60_000);
	expect(inSight()).toEqual(["Connection lost"]);
	act(() => link.set({ phase: "ready" }));
	expect(inSight()).toEqual(["Incus stopped responding"]);
	act(() => clearReadError("page"));
	await wait(500);
	expect(live()).toHaveLength(0);
});

test("an action that fails says what and why", async () => {
	vi.stubGlobal(
		"fetch",
		vi.fn(async () =>
			Response.json(
				{ type: "error", error: "Instance is busy", error_code: 500 },
				{ status: 500 },
			),
		),
	);
	render(
		<Toaster>
			<Actions
				instance={
					{ name: "nixos", project: "default", status: "Running" } as never
				}
				onPending={vi.fn()}
				refresh={vi.fn()}
				onFailure={vi.fn()}
				onMoved={vi.fn()}
				onDeleted={vi.fn()}
			/>
		</Toaster>,
	);
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Stop" }));
		await vi.advanceTimersByTimeAsync(50);
	});
	expect(inSight()).toEqual(["Could not stop nixos"]);
	expect(document.querySelector(".toast-detail")?.textContent).toBe(
		"Instance is busy",
	);
});
