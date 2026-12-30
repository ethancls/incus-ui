// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type Column, DataTable } from "../../src/layout/data-table.tsx";

interface Item {
	name: string;
	state: string;
	address?: string;
	pool: string;
}
const rows: Item[] = [
	{ name: "web", state: "Running", address: "10.0.0.2", pool: "fast" },
	{ name: "db", state: "Stopped", pool: "slow" },
];
const columns: Column<Item>[] = [
	{ key: "name", label: "Name", value: (row) => row.name },
	{ key: "state", label: "State", value: (row) => row.state, card: "side" },
	{
		key: "address",
		label: "Address",
		value: (row) => row.address,
		card: "line",
	},
	{ key: "pool", label: "Pool", value: (row) => row.pool, priority: 3 },
];

let width = 0;
beforeEach(() => {
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
		() => width,
	);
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
	vi.restoreAllMocks();
});

function List() {
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	return (
		<DataTable
			label="Things"
			rows={rows}
			columns={columns}
			rowKey={(row) => row.name}
			rowLabel={(row) => row.name}
			selected={selected}
			onSelect={setSelected}
			actions={(row) => <button type="button">{`Stop ${row.name}`}</button>}
		/>
	);
}

test("a wide list is a table whose columns carry their priority", () => {
	width = 1142;
	render(<List />);
	expect(screen.getByRole("table")).toBeTruthy();
	const pool = screen.getByRole("columnheader", { name: "Pool" });
	expect(pool.getAttribute("data-priority")).toBe("3");
	expect(screen.getByText("None")).toBeTruthy();
});

test("a narrow list is made of cards that keep actions, sorting and selection", async () => {
	width = 332;
	render(<List />);
	expect(screen.queryByRole("table")).toBeNull();
	const cards = () => screen.getAllByRole("listitem");
	expect(cards()[0]?.textContent).toContain("10.0.0.2");
	expect(cards()[0]?.textContent).not.toContain("fast");
	// A missing address is left out rather than shown as an unnamed "None".
	expect(cards()[1]?.textContent).not.toContain("None");
	expect(screen.getByRole("button", { name: "Stop db" })).toBeTruthy();

	fireEvent.click(screen.getByRole("button", { name: "Sort" }));
	fireEvent.click(await screen.findByRole("menuitem", { name: "Name" }));
	expect(cards()[0]?.textContent).toContain("db");

	expect(screen.queryByRole("checkbox")).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Select" }));
	fireEvent.click(
		within(cards()[0] as HTMLElement).getByRole("checkbox", {
			name: "Select db",
		}),
	);
	expect(cards()[0]?.hasAttribute("data-selected")).toBe(true);
	fireEvent.click(screen.getByRole("button", { name: "Done" }));
	expect(screen.queryByRole("checkbox")).toBeNull();
	expect(cards()[0]?.hasAttribute("data-selected")).toBe(false);
});
