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
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";

const navigate = vi.fn();
vi.mock("@tanstack/react-router", async (original) => ({
	...(await original<typeof import("@tanstack/react-router")>()),
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
	useLocation: () => ({ pathname: "/networks", search: {} }),
	useNavigate: () => navigate,
	useSearch: () => ({ item: "web" }),
}));
vi.mock("@/layout/view", () => ({
	ViewHeader: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/router", () => ({ getRouter: () => ({}) }));
vi.mock("../../shared/state/src/index.ts", () => ({
	useProjectScope: () => ({
		scope: { allProjects: false, project: "default" },
	}),
}));

import { ResourcePage } from "../../src/resources/resource-page.tsx";

interface Item {
	name: string;
}

afterEach(cleanup);

const show = (read: () => Promise<Item[]>, remove = async () => {}) =>
	render(
		<ResourcePage<Item>
			title="Things"
			kind="network"
			full
			read={read}
			columns={[{ key: "name", label: "Name", value: (row) => row.name }]}
			rowKey={(row) => row.name}
			rowLabel={(row) => row.name}
			details={() => []}
			remove={remove}
		/>,
	);

const things = async () => [{ name: "web" }];

test("Delete on a page of its own asks right away and deletes once confirmed", async () => {
	const remove = vi.fn(async () => {});
	show(things, remove);
	fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
	const window = await screen.findByRole("dialog", { name: "Delete web?" });
	expect(remove).not.toHaveBeenCalled();
	await act(async () => {
		fireEvent.click(within(window).getByRole("button", { name: "Delete" }));
	});
	expect(remove).toHaveBeenCalledWith({ name: "web" });
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("a failed read does not say that the item is gone", async () => {
	const { container } = show(async () => {
		throw new Error("Internal error");
	});
	await waitFor(() => expect(container.querySelector("output")).toBeNull());
	expect(screen.queryByText("Not found in this project")).toBeNull();
});

test("an item missing from a list that was read is not found", async () => {
	show(async () => []);
	expect(await screen.findByText("Not found in this project")).toBeTruthy();
});
