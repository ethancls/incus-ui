// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { cleanup, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

vi.mock("@tanstack/react-router", async (original) => ({
	...(await original<typeof import("@tanstack/react-router")>()),
	useLocation: () => ({ hash: "" }),
}));

import type { InstanceDetail } from "../../src/instance/api.ts";
import { InstanceContext } from "../../src/instance/context.ts";
import { WhoHasAccess } from "../../src/instance/overview.tsx";

const entry = (identifier: string, role: string) => ({
	identifier,
	role,
	provider: "tls",
});

const answer = [
	entry("zoe", "view"),
	entry("bob", "operator"),
	entry("uma", "user"),
	entry("carol", "admin"),
	entry("alice", "operator"),
];

async function shown(entries: typeof answer) {
	vi.stubGlobal("fetch", async (input: string) =>
		Response.json({
			type: "sync",
			metadata: input.includes("/access") ? entries : [],
		}),
	);
	const instance = { name: "one", project: "default" } as InstanceDetail;
	render(
		<InstanceContext value={{ instance, refresh: () => {} }}>
			<WhoHasAccess />
		</InstanceContext>,
	);
	await screen.findByText("carol");
	const names = screen.getAllByText(/^(alice|bob|carol|uma|zoe)$/);
	const order = names.map((name) => name.textContent);
	cleanup();
	return order;
}

test("lists who has access by role then name, however Incus answers", async () => {
	const expected = ["carol", "alice", "bob", "uma", "zoe"];
	expect(await shown(answer)).toEqual(expected);
	expect(await shown([...answer].reverse())).toEqual(expected);
});
