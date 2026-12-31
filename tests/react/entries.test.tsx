// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fr } from "../../src/i18n/fr.ts";

vi.mock("@/create/form", () => ({
	NameInput: (props: Record<string, unknown>) => <input {...props} />,
}));

import { SnapshotList } from "../../src/instance/entries.tsx";

const rows = [
	{
		name: "avant-maj",
		created_at: "2026-12-01T10:00:00Z",
		expires_at: "0001-01-01T00:00:00Z",
		stateful: false,
	},
];

beforeEach(() => {
	vi.stubGlobal(
		"matchMedia",
		(media: string): MediaQueryList => ({
			matches: false,
			media,
			onchange: null,
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
			addListener: vi.fn(),
			removeListener: vi.fn(),
			dispatchEvent: () => true,
		}),
	);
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
		vi.fn(async () =>
			Response.json({ type: "sync", status_code: 200, metadata: rows }),
		),
	);
});

afterEach(cleanup);

test("shared snapshot list talks the same way for an instance and a volume", async () => {
	const save = vi.fn(async () => undefined);
	const remove = vi.fn(async () => undefined);
	render(
		<SnapshotList
			url="/1.0/storage-pools/default/volumes/custom/donnees/snapshots?project=default"
			rowName={(row) => row.name}
			save={save}
			restore={vi.fn(async () => undefined)}
			remove={remove}
		/>,
	);
	const name = await screen.findByRole("button", { name: "avant-maj" });
	expect(
		screen.getByRole("button", { name: "Restore avant-maj" }),
	).toBeTruthy();
	expect(screen.getByRole("button", { name: "Rename avant-maj" })).toBeTruthy();
	expect(screen.queryByRole("button", { name: /^Delete/ })).toBeNull();
	expect(fr["Restore {snapshot}"]).toBe("Restaurer {snapshot}");

	fireEvent.click(name);
	const drawer = await screen.findByRole("dialog");
	expect(within(drawer).getByRole("button", { name: "Cancel" })).toBeTruthy();
	const input = within(drawer).getByRole("textbox", { name: "Name" });
	fireEvent.change(input, { target: { value: "renamed" } });
	await waitFor(() => within(drawer).getByRole("button", { name: "Save" }));
	fireEvent.click(within(drawer).getByRole("button", { name: "Cancel" }));
	const leave = await screen.findByRole("dialog");
	expect(leave.textContent).toContain("Leave without saving?");
	fireEvent.click(within(leave).getByRole("button", { name: "Discard" }));
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

	fireEvent.click(screen.getByRole("checkbox", { name: "Select avant-maj" }));
	fireEvent.click(screen.getByRole("button", { name: "Delete" }));
	const confirm = await screen.findByRole("dialog");
	expect(confirm.textContent).toContain("Delete avant-maj?");
	expect(confirm.textContent).toContain("cannot be undone");
	await act(async () => {
		fireEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
	});
	await waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
});
