// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

vi.mock("@/router", () => ({ getRouter: () => ({}) }));

import {
	type Action,
	actions,
	forgetRights,
	learnRights,
	rightsRefused,
	useAnswer,
	useCan,
	useRoles,
} from "../../src/auth/rights.ts";
import { reach } from "../../src/layout/reach.ts";
import { grants, type Held, serveIncus } from "./support/incus.ts";

const roles: Held[] = ["admin", "operator", "user", "viewer", "viewer-all"];

/** The object of the model an action is about. */
const objectOf = (action: Action, project: string) => {
	const [kind] = actions[action];
	return (
		{
			server: "server:incus",
			project: `project:${project}`,
			storage_pool: "storage_pool:pool",
			network_integration: "network_integration:ovn",
			storage_bucket: `storage_bucket:${project}/pool/x`,
			storage_volume: `storage_volume:${project}/pool/custom/x`,
		}[kind as string] ?? `${kind}:${project}/x`
	);
};

const everything = (role: Held) => role === "admin" || role === "viewer-all";

const learn = async (
	role: Held,
	options?: Parameters<typeof serveIncus>[1],
) => {
	const asked = serveIncus(role, options);
	await act(() => learnRights(everything(role)));
	return asked;
};

beforeEach(() => {
	forgetRights();
	sessionStorage.clear();
});

test.each(
	roles,
)("what is offered to the role %s is what Incus would accept", async (role) => {
	await learn(role);
	const { result } = renderHook(useCan);
	for (const project of ["web", "db"])
		for (const action of Object.keys(actions) as Action[])
			expect(
				`${action} on ${project}: ${result.current(action, project)}`,
			).toBe(
				`${action} on ${project}: ${grants(role, objectOf(action, project), actions[action][1])}`,
			);
});

test.each(roles)("finding out the role %s only reads", async (role) => {
	const asked = await learn(role);
	expect(asked.every(({ method }) => method === "GET")).toBe(true);
	expect(asked.length).toBeLessThan(8);
});

test("the role is named when it is certain", async () => {
	const named = async (
		role: Held,
		options?: Parameters<typeof serveIncus>[1],
	) => {
		forgetRights();
		await learn(role, options);
		return renderHook(useRoles).result.current;
	};
	expect(await named("admin")).toEqual({ server: "admin", projects: [] });
	for (const role of ["operator", "user", "viewer"] as const)
		expect(await named(role)).toEqual({
			server: undefined,
			projects: [{ name: "web", role }],
		});
	expect(await named("viewer-all")).toEqual({ server: "viewer", projects: [] });
	expect(await named("viewer", { openfga: true })).toBeUndefined();
	expect(await named("viewer", { broken: true })).toBeUndefined();
});

test("a viewer of everything is known even when Incus keeps its configuration", async () => {
	serveIncus("viewer-all");
	await act(() => learnRights(false));
	expect(renderHook(useRoles).result.current).toEqual({
		server: "viewer",
		projects: [],
	});
	const can = renderHook(useCan).result.current;
	expect(can("server.config")).toBe(false);
	expect(can("integration.view")).toBe(true);
});

test("nothing is hidden from someone whose rights are unknown", async () => {
	await learn("viewer", { broken: true });
	const { result } = renderHook(useCan);
	for (const action of Object.keys(actions) as Action[])
		expect(result.current(action, "web")).toBe(true);
});

test("where projects cannot answer, each instance does", async () => {
	await learn("user", { openfga: true });
	const { result } = renderHook(useCan);
	expect(result.current("instance.create", "web")).toBe(true);
	expect(result.current("server.edit")).toBe(false);
	act(() => {
		result.current("instance.edit", "web", "x");
	});
	await waitFor(() =>
		expect(result.current("instance.exec", "web", "x")).toBe(true),
	);
	expect(result.current("instance.edit", "web", "x")).toBe(false);
});

test("what a project keeps in the default one follows the rights held there", async () => {
	await learn("operator", { projects: { web: {} } });
	const { result } = renderHook(useCan);
	expect(result.current("instance.create", "web")).toBe(true);
	expect(result.current("profile.create", "web")).toBe(false);
	expect(result.current("network.edit", "web")).toBe(false);
});

test("a refused change looks at the role again, and the page follows", async () => {
	await learn("operator");
	const { result } = renderHook(useCan);
	const before = result.current;
	expect(before("instance.edit", "web")).toBe(true);
	serveIncus("viewer");
	rightsRefused();
	expect(result.current("instance.edit", "web")).toBe(true);
	const later = Date.now() + 60_000;
	const now = Date.now;
	Date.now = () => later;
	try {
		rightsRefused();
	} finally {
		Date.now = now;
	}
	await waitFor(() =>
		expect(result.current("instance.edit", "web")).toBe(false),
	);
	expect(result.current).not.toBe(before);
});

const pages: [path: string, search: Record<string, unknown>, open: Held[]][] = [
	["/", {}, roles],
	["/instances", {}, roles],
	["/storage/buckets", {}, roles],
	["/projects", {}, roles],
	["/settings", {}, roles],
	["/activity", {}, ["admin", "operator", "user"]],
	["/access", {}, ["admin"]],
	["/access/settings", {}, ["admin"]],
	["/settings", { tab: "configuration" }, ["admin", "viewer-all"]],
	["/settings", { tab: "history" }, ["admin"]],
	["/networks/integrations", {}, ["admin", "viewer-all"]],
	["/new/instance", {}, ["admin", "operator"]],
	["/new/project", {}, ["admin"]],
	["/new/storage-pool", {}, ["admin"]],
	["/instances/web/x", {}, roles],
	["/instances/web/x/configuration", {}, roles],
	["/instances/web/x/terminal", {}, ["admin", "operator", "user"]],
	[
		"/instances/web/x/terminal",
		{ view: "console" },
		["admin", "operator", "user"],
	],
	["/instances/web/x/files", {}, ["admin", "operator", "user"]],
	["/instances/db/x/files", {}, ["admin"]],
];

test.each(
	roles,
)("the role %s opens the pages it has a use for", async (role) => {
	await learn(role);
	const ask = renderHook(useAnswer).result.current;
	for (const [path, search, open] of pages)
		expect(
			`${path} ${JSON.stringify(search)} ${reach(ask, path, search)}`,
		).toBe(`${path} ${JSON.stringify(search)} ${open.includes(role)}`);
});
