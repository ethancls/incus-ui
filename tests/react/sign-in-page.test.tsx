// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, test, vi } from "vitest";

vi.mock("@tanstack/react-router", async (original) => ({
	...(await original<typeof import("@tanstack/react-router")>()),
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
	useBlocker: () => ({ status: "idle" }),
}));
vi.mock("@/router", () => ({ getRouter: () => ({}) }));

import type { ServerState } from "../../src/access/api.ts";
import { type GroupAccess, writeScriptlet } from "../../src/access/groups.ts";
import { SignInSetup } from "../../src/access/setup.tsx";

const access: GroupAccess = {
	claim: "groups",
	standard: false,
	rules: [
		{ group: "Admins", role: "admin" },
		{ group: "Users", role: "viewer" },
	],
};

function page(server: Partial<ServerState>) {
	render(
		<SignInSetup
			server={server as ServerState}
			etag=""
			projects={[{ name: "default" }]}
			onDirty={() => {}}
			onAdvanced={() => {}}
			onReload={() => {}}
		/>,
	);
}

const configured = {
	"oidc.issuer": "https://id.test",
	"oidc.client.id": "incus",
	"oidc.scopes": "openid, groups",
	"authorization.client.oidc": "scriptlet",
	"authorization.scriptlet": writeScriptlet(access),
};

const save = () => screen.getByRole("button", { name: /^Save/ });

test("a configured provider is summed up, and the roles come at once", () => {
	page({ config: configured });
	expect(screen.queryByRole("textbox", { name: "Issuer" })).toBe(null);
	const table = screen.getByRole("table", { name: "Roles" });
	const row = (name: string) =>
		within(table)
			.getByRole("rowheader", { name })
			.closest("tr") as HTMLTableRowElement;
	const cells = (name: string) =>
		[...row(name).querySelectorAll("td")].map((cell) => cell.textContent);
	expect(cells("Groups")).toEqual([
		"Admins",
		"None",
		"None",
		"UsersAll projects",
	]);
	expect(cells("Start and stop")).toEqual(["Yes", "Yes", "No", "No"]);
	expect(screen.queryByRole("button", { name: /^Save/ })).toBe(null);
	fireEvent.click(screen.getByRole("button", { name: "Edit" }));
	expect(screen.getByRole("textbox", { name: "Issuer" })).toBeTruthy();
});

test("saving lists what changes before it is sent", () => {
	page({ config: configured });
	fireEvent.change(screen.getAllByRole("textbox", { name: "Group" })[1], {
		target: { value: "Readers" },
	});
	fireEvent.click(save());
	const dialog = screen.getByRole("dialog");
	expect(
		within(dialog)
			.getAllByRole("listitem")
			.map((line) => line.textContent),
	).toEqual([
		"Added: Readers · Viewer · All projects",
		"Removed: Users · Viewer · All projects",
	]);
});

test("someone signed in through the provider cannot drop every administrator", () => {
	page({ config: configured, auth_user_method: "oidc" });
	fireEvent.change(screen.getAllByRole("textbox", { name: "Group" })[0], {
		target: { value: "" },
	});
	expect(screen.getByRole("alert").textContent).toContain(
		"You would lose access",
	);
	expect(save().hasAttribute("disabled")).toBe(true);
	fireEvent.change(screen.getAllByRole("textbox", { name: "Group" })[0], {
		target: { value: "Others" },
	});
	expect(save().hasAttribute("disabled")).toBe(true);
	fireEvent.click(
		screen.getByRole("checkbox", { name: "I am in one of them" }),
	);
	expect(save().hasAttribute("disabled")).toBe(false);
});
