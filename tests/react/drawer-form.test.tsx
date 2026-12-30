// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { DrawerForm } from "../../src/instance/ui.tsx";

afterEach(cleanup);

test("shows the submit button only after a change and asks confirmation with the form data", async () => {
	const onSubmit = vi.fn(async (_data: FormData) => undefined);
	const onClose = vi.fn();
	render(
		<DrawerForm
			title="Edit"
			submit="Save"
			whenChanged
			onClose={onClose}
			confirm={(data) =>
				data.get("name") === "new"
					? { title: "Rename?", submit: "Rename", body: <p>body</p> }
					: undefined
			}
			onSubmit={onSubmit}
		>
			<label>
				Name
				<input name="name" defaultValue="old" />
			</label>
		</DrawerForm>,
	);
	expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
	const input = screen.getByRole("textbox", { name: /Name/ });
	fireEvent.change(input, { target: { value: "new" } });
	const save = await waitFor(() =>
		screen.getByRole("button", { name: "Save" }),
	);
	fireEvent.submit(save.closest("form") as HTMLFormElement);
	expect(onSubmit).not.toHaveBeenCalled();
	expect(screen.getByRole("dialog").textContent).toContain("Rename?");
	fireEvent.click(screen.getByRole("button", { name: "Rename" }));
	await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
	expect(onSubmit.mock.calls[0][0].get("name")).toBe("new");
});
