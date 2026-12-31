// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ManageDialog } from "../../src/instance/manage.tsx";
import { DrawerForm } from "../../src/instance/ui.tsx";

const images = [
	{
		fingerprint: "aaa111",
		type: "container",
		aliases: [{ name: "alpine" }],
		properties: null,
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
			Response.json({ type: "sync", status_code: 200, metadata: images }),
		),
	);
});

afterEach(cleanup);

const instance = {
	name: "test-ct",
	project: "default",
	type: "container",
	status: "Running",
	created_at: "2026-01-01T00:00:00Z",
	architecture: "x86_64",
	description: "",
	ephemeral: false,
	stateful: false,
	profiles: ["default"],
	devices: {},
	expanded_devices: {},
	config: {},
	expanded_config: {},
} as never;

test("closing an untouched rebuild drawer does not ask to save", async () => {
	const onClose = vi.fn();
	render(
		<ManageDialog
			kind="rebuild"
			instance={instance}
			onClose={onClose}
			onChanged={vi.fn()}
			onMoved={vi.fn()}
			onDeleted={vi.fn()}
		/>,
	);
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0));
	});
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Close" }));
	});
	expect(onClose).toHaveBeenCalled();
	expect(screen.queryByText("Leave without saving?")).toBeNull();
});

test("a destructive drawer never offers to save from the leave prompt", async () => {
	render(
		<DrawerForm
			title="Rebuild test-ct"
			submit="Rebuild"
			danger
			changed
			onClose={vi.fn()}
			onSubmit={vi.fn(async () => undefined)}
		>
			<label>
				Name
				<input defaultValue="x" />
			</label>
		</DrawerForm>,
	);
	fireEvent.click(screen.getByRole("button", { name: "Close" }));
	const dialog = screen.getByRole("dialog");
	expect(dialog.textContent).toContain("Leave without saving?");
	expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
	expect(screen.getByRole("button", { name: "Discard" })).toBeTruthy();
});

function openRebuild(config: Record<string, string>) {
	return render(
		<ManageDialog
			kind="rebuild"
			instance={{ ...(instance as object), config } as never}
			onClose={vi.fn()}
			onChanged={vi.fn()}
			onMoved={vi.fn()}
			onDeleted={vi.fn()}
		/>,
	);
}

test("a rebuild waits for an image when the original one is unknown", async () => {
	openRebuild({ "volatile.base_image": "gone" });
	expect(
		(await screen.findByRole("combobox", { name: "Image" })).textContent,
	).toContain("Choose an image");
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0));
	});
	expect(screen.getByRole("combobox", { name: "Image" }).textContent).toContain(
		"Choose an image",
	);
	expect(
		screen.getByRole<HTMLButtonElement>("button", { name: "Rebuild" }).disabled,
	).toBe(true);
});

test("a rebuild starts from the image the instance came from", async () => {
	openRebuild({ "volatile.base_image": "aaa111" });
	await vi.waitFor(() =>
		expect(
			screen.getByRole("combobox", { name: "Image" }).textContent,
		).toContain("alpine"),
	);
	expect(
		screen.getByRole<HTMLButtonElement>("button", { name: "Rebuild" }).disabled,
	).toBe(false);
});
