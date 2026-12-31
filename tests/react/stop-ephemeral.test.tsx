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
import { Actions } from "../../src/instance/actions.tsx";
import { useInstanceActions } from "../../src/monitoring/instance-actions.tsx";

let writes: string[];

beforeEach(() => {
	writes = [];
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string) => {
			writes.push(url);
			return Response.json({ type: "sync", status_code: 200, metadata: {} });
		}),
	);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

const instance = (name: string, ephemeral: boolean) =>
	({ name, project: "default", status: "Running", ephemeral }) as never;

const press = (scope: HTMLElement, name: string) =>
	act(async () => {
		fireEvent.click(within(scope).getByRole("button", { name }));
	});

test("stopping an ephemeral instance asks first, then leaves its page", async () => {
	const onDeleted = vi.fn();
	render(
		<Actions
			instance={instance("job", true)}
			onPending={vi.fn()}
			refresh={vi.fn()}
			onFailure={vi.fn()}
			onMoved={vi.fn()}
			onDeleted={onDeleted}
		/>,
	);
	await press(document.body, "Stop");
	expect(writes).toHaveLength(0);
	const dialog = screen.getByRole("dialog");
	expect(dialog.textContent).toContain("Incus deletes it when it stops");
	await press(dialog, "Stop");
	expect(writes).toHaveLength(1);
	expect(onDeleted).toHaveBeenCalledTimes(1);
});

function List({ ephemeral }: { ephemeral: boolean }) {
	const { act: change, confirmation } = useInstanceActions(vi.fn());
	const targets = [instance("web", false), instance("job", ephemeral)];
	return (
		<>
			<button type="button" onClick={() => change(targets, "stop")}>
				Stop both
			</button>
			{confirmation}
		</>
	);
}

test("a selection holding an ephemeral instance asks before stopping any", async () => {
	render(<List ephemeral />);
	await press(document.body, "Stop both");
	expect(writes).toHaveLength(0);
	const dialog = screen.getByRole("dialog");
	expect(dialog.textContent).toContain("Stop 2 instances?");
	expect(dialog.textContent).toContain("when they stop: job.");
	await press(dialog, "Stop");
	expect(writes).toHaveLength(2);
});

test("ordinary instances stop at once", async () => {
	render(<List ephemeral={false} />);
	await press(document.body, "Stop both");
	expect(writes).toHaveLength(2);
	expect(screen.queryByRole("dialog")).toBeNull();
});
