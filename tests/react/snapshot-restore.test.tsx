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

vi.mock("@/create/form", () => ({
	NameInput: (props: Record<string, unknown>) => <input {...props} />,
}));

import { InstanceContext } from "../../src/instance/context.ts";
import { InstanceSnapshots } from "../../src/instance/snapshots.tsx";

const bodies: unknown[] = [];
const snapshot = (name: string, stateful: boolean) => ({
	name,
	stateful,
	created_at: "2026-12-01T10:00:00Z",
	expires_at: "0001-01-01T00:00:00Z",
});

beforeEach(() => {
	bodies.length = 0;
	vi.stubGlobal("matchMedia", (media: string) => ({
		matches: false,
		media,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
	}));
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	);
	vi.stubGlobal(
		"fetch",
		vi.fn(async (_url: string, init: RequestInit = {}) => {
			if (init.method === "PUT") bodies.push(JSON.parse(String(init.body)));
			return Response.json({
				type: "sync",
				status_code: 200,
				metadata: [snapshot("with", true), snapshot("without", false)],
			});
		}),
	);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

async function openRestore(name: string) {
	const instance = {
		name: "vm",
		project: "default",
		type: "virtual-machine",
		status: "Running",
		config: {},
	} as never;
	render(
		<InstanceContext value={{ instance, refresh: vi.fn() }}>
			<InstanceSnapshots />
		</InstanceContext>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: `Restore ${name}` }),
	);
	return screen.findByRole("dialog");
}

const confirm = (dialog: HTMLElement) =>
	act(async () => {
		fireEvent.click(within(dialog).getByRole("button", { name: "Restore" }));
	});

test("a snapshot with memory gives it back unless the box is cleared", async () => {
	const dialog = await openRestore("with");
	expect(
		within(dialog).getByRole("checkbox", { name: "Restore the memory too" }),
	).toBeTruthy();
	await confirm(dialog);
	expect(bodies).toEqual([{ restore: "with", stateful: true }]);
});

test("the disk alone comes back when the box is cleared", async () => {
	const dialog = await openRestore("with");
	fireEvent.click(within(dialog).getByRole("checkbox"));
	await confirm(dialog);
	expect(bodies).toEqual([{ restore: "with" }]);
});

test("a snapshot without memory offers nothing about it", async () => {
	const dialog = await openRestore("without");
	expect(within(dialog).queryByRole("checkbox")).toBeNull();
	await confirm(dialog);
	expect(bodies).toEqual([{ restore: "without" }]);
});
