// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { beforeEach, expect, test, vi } from "vitest";

vi.mock("@tanstack/react-router", async (original) => ({
	...(await original<typeof import("@tanstack/react-router")>()),
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
	useLocation: () => ({ pathname: "/networks", search: {} }),
	useNavigate: () => () => {},
	useSearch: () => ({ item: "lan" }),
}));
vi.mock("@/layout/view", () => ({
	ViewHeader: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/router", () => ({ getRouter: () => ({}) }));
vi.mock("../../shared/state/src/index.ts", () => ({
	useProjectScope: () => ({ scope: { allProjects: false, project: "web" } }),
}));

import { forgetRights, learnRights } from "../../src/auth/rights.ts";
import { Actions } from "../../src/instance/actions.tsx";
import { ResourcePage } from "../../src/resources/resource-page.tsx";
import { type Held, serveIncus } from "./support/incus.ts";

beforeEach(() => {
	forgetRights();
	sessionStorage.clear();
});

const learn = async (role: Held) => {
	serveIncus(role);
	await act(() => learnRights(role === "admin" || role === "viewer-all"));
};

const instance = {
	name: "x",
	project: "web",
	status: "Running",
	status_code: 103,
	type: "container",
	config: {},
	devices: {},
	profiles: [],
} as unknown as ComponentProps<typeof Actions>["instance"];

const all = [
	"Freeze",
	"Force stop",
	"Tunnel to my computer",
	"Rename",
	"Copy",
	"Move",
	"Rebuild",
	"Delete",
];

test.each<[Held, buttons: string[], menu: string[]]>([
	["admin", ["Restart", "Stop"], all],
	["operator", ["Restart", "Stop"], all],
	["user", [], ["Tunnel to my computer"]],
	["viewer", [], []],
	["viewer-all", [], []],
])("the role %s has the instance actions Incus accepts", async (role, buttons, menu) => {
	await learn(role);
	render(
		<Actions
			{...({
				instance,
				act: () => {},
				onChanged: () => {},
				onMoved: () => {},
				onDeleted: () => {},
			} as unknown as ComponentProps<typeof Actions>)}
		/>,
	);
	for (const name of ["Restart", "Stop"])
		expect(!!screen.queryByRole("button", { name })).toBe(
			buttons.includes(name),
		);
	const more = screen.queryByRole("button", { name: "More actions" });
	expect(!!more).toBe(menu.length > 0);
	if (!more) return;
	fireEvent.click(more);
	const items = await screen.findAllByRole("menuitem");
	expect(
		all.filter((name) =>
			items.some((item) => item.textContent?.startsWith(name)),
		),
	).toEqual(menu);
	expect(items).toHaveLength(menu.length);
});

test.each<[Held, boolean]>([
	["admin", true],
	["operator", true],
	["user", false],
	["viewer", false],
	["viewer-all", false],
])("the role %s finds Delete on a network: %s", async (role, offered) => {
	await learn(role);
	render(
		<ResourcePage<{ name: string; project: string }>
			title="Networks"
			kind="network"
			full
			read={async () => [{ name: "lan", project: "web" }]}
			columns={[{ key: "name", label: "Name", value: (row) => row.name }]}
			rowKey={(row) => row.name}
			rowLabel={(row) => row.name}
			details={() => [["Type", "bridge"]]}
			remove={async () => {}}
		/>,
	);
	await screen.findByText("bridge");
	expect(!!screen.queryByRole("button", { name: "Delete" })).toBe(offered);
});
