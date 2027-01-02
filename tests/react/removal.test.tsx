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
import { useRemoval } from "../../src/layout/removal.tsx";
import { Toaster } from "../../src/layout/toaster.tsx";
import { ListTab } from "../../src/resources/editing/ui.tsx";

beforeEach(() => {
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

function List({ remove }: { remove(name: string): Promise<unknown> }) {
	const removal = useRemoval<string>({
		rows: ["a", "b", "kept"],
		rowKey: (name) => name,
		blocked: (name) => (name === "kept" ? "Used by 1 item" : undefined),
		remove,
		onDone: vi.fn(),
	});
	return (
		<ListTab
			label="Keys"
			rows={["a", "b", "kept"]}
			columns={[{ key: "name", label: "Name", value: (name) => name }]}
			rowKey={(name) => name}
			removal={removal}
		/>
	);
}

const pick = (name: string) =>
	fireEvent.click(screen.getByRole("checkbox", { name: `Select ${name}` }));

test("picked rows are named, deleted one by one, and a refusal is told", async () => {
	const remove = vi.fn(async (name: string) => {
		if (name === "b") throw new Error("still in use");
	});
	render(
		<Toaster>
			<List remove={remove} />
		</Toaster>,
	);
	pick("a");
	pick("b");
	pick("kept");
	fireEvent.click(screen.getByRole("button", { name: "Delete" }));
	const window = await screen.findByRole("dialog", { name: "Delete 2 items?" });
	expect(
		within(window)
			.getAllByRole("listitem")
			.map((item) => item.textContent),
	).toEqual(["a", "b"]);
	expect(remove).not.toHaveBeenCalled();
	await act(async () => {
		fireEvent.click(within(window).getByRole("button", { name: "Delete" }));
	});
	expect(remove.mock.calls.map(([name]) => name)).toEqual(["a", "b"]);
	expect(screen.getByRole("alert").textContent).toBe(
		"Could not delete bstill in use",
	);
});

test("a row that must stay says why instead of asking", () => {
	render(<List remove={vi.fn(async () => undefined)} />);
	pick("kept");
	fireEvent.click(
		screen.getByRole("button", { name: "Delete. Used by 1 item" }),
	);
	expect(screen.queryByRole("dialog")).toBeNull();
});
