// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ConfirmDialog } from "../../src/layout/controls.tsx";

afterEach(cleanup);

test("keeps Cancel disabled and the window open while the request is in flight", async () => {
	let finish!: () => void;
	const onConfirm = vi.fn(
		() =>
			new Promise<void>((resolve) => {
				finish = resolve;
			}),
	);
	const onClose = vi.fn();
	render(
		<ConfirmDialog
			title="Delete web?"
			submit="Delete"
			onClose={onClose}
			onConfirm={onConfirm}
		>
			<p>This cannot be undone.</p>
		</ConfirmDialog>,
	);
	const submit = screen.getByRole("button", { name: "Delete" });
	const cancel = screen.getByRole("button", { name: "Cancel" });
	await act(async () => {
		fireEvent.click(submit);
	});
	expect(submit.getAttribute("aria-busy")).toBe("true");
	expect((cancel as HTMLButtonElement).disabled).toBe(true);
	expect(onClose).not.toHaveBeenCalled();
	await act(async () => {
		finish();
	});
	expect(onClose).toHaveBeenCalledTimes(1);
});

test("shows Incus's message and stays open when the request fails", async () => {
	const onClose = vi.fn();
	render(
		<ConfirmDialog
			title="Delete web?"
			submit="Delete"
			onClose={onClose}
			onConfirm={() => Promise.reject(new Error("Profile is in use"))}
		/>,
	);
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Delete" }));
	});
	expect(screen.getByRole("alert").textContent).toContain("Profile is in use");
	expect(onClose).not.toHaveBeenCalled();
	expect(
		(screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement)
			.disabled,
	).toBe(false);
});
