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
import { Actions } from "../../src/instance/actions.tsx";

afterEach(cleanup);

async function openMenu(status: string) {
	render(
		<Actions
			instance={{ name: "web", project: "default", status } as never}
			onPending={vi.fn()}
			refresh={vi.fn()}
			onFailure={vi.fn()}
			onMoved={vi.fn()}
			onDeleted={vi.fn()}
		/>,
	);
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "More actions" }));
	});
}

const blocked = () =>
	screen
		.getAllByRole("menuitem")
		.filter((item) => item.getAttribute("aria-disabled") === "true")
		.map((item) => item.textContent);

test("a running instance says why it cannot be renamed, rebuilt or deleted", async () => {
	await openMenu("Running");
	expect(blocked()).toEqual([
		"RenameStop the instance first.",
		"RebuildStop the instance first.",
		"DeleteStop the instance first.",
	]);
	await act(async () => {
		fireEvent.click(screen.getByRole("menuitem", { name: /^Delete/ }));
	});
	expect(screen.queryByRole("dialog")).toBeNull();
	expect(screen.getByRole("menuitem", { name: /^Delete/ })).toBeTruthy();
});

test("a stopped instance blocks nothing", async () => {
	await openMenu("Stopped");
	expect(blocked()).toEqual(["Tunnel to my computer"]);
});
