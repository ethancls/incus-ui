// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { beforeEach, expect, test, vi } from "vitest";

vi.mock("@/auth/session", async (original) => ({
	...(await original<object>()),
	guard: async () => ({ session: { state: "trusted" } }),
}));

vi.mock("@/layout/connection-status", () => ({
	ConnectionStatus: () => null,
}));

import { routeTree } from "../../src/routeTree.gen.ts";

beforeEach(() => {
	vi.stubGlobal("scrollTo", vi.fn());
});

const open = async (path: string) => {
	const router = createRouter({
		routeTree,
		basepath: "/ui",
		history: createMemoryHistory({ initialEntries: [`/ui${path}`] }),
	});
	await router.load();
	return router.state.location.href;
};

const instance = "/instances/default/web";

test.each([
	["/console", "/terminal?view=console"],
	["/logs?view=console", "/terminal?view=console"],
	["/snapshots", "/backups"],
	["/advanced", "/configuration#advanced"],
	["/access", "#access"],
])("the former address %s leads to %s", async (from, to) => {
	expect(await open(instance + from)).toBe(instance + to);
});

test.each([
	"",
	"/terminal",
	"/terminal?view=console",
	"/backups",
	"/files",
	"/logs",
	"/configuration",
])("%s stays where it is", async (path) => {
	expect(await open(instance + path)).toBe(instance + path);
});
