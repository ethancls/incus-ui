// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../../src/resources/editing/keys.ts", () => ({ useKeys: () => [] }));

import { GroupDialog } from "../../src/cluster/groups.tsx";
import { EditMember } from "../../src/cluster/member-dialogs.tsx";

const member = {
	server_name: "ms-a2",
	url: "https://192.0.2.1:8443",
	description: "",
	status: "Online",
	message: "",
	roles: ["database"],
	groups: ["default"],
	config: { "scheduler.instance": "manual", "user.note": "old" },
	failure_domain: "default",
	architecture: "x86_64",
	database: true,
};
const group = {
	name: "default",
	description: "",
	members: ["ms-a2"],
	config: { "user.note": "old" },
	used_by: [],
};
const writes: { method?: string; headers: Headers; body: unknown }[] = [];

beforeEach(() => {
	writes.length = 0;
	vi.stubGlobal("matchMedia", (media: string) => ({
		matches: false,
		media,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
	}));
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	);
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit = {}) => {
			if (init.method && init.method !== "GET")
				writes.push({
					method: init.method,
					headers: new Headers(init.headers),
					body: JSON.parse(String(init.body)),
				});
			return Response.json(
				{
					type: "sync",
					status_code: 200,
					metadata: url.includes("/groups/") ? group : member,
				},
				{ headers: { etag: "abc" } },
			);
		}),
	);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

const save = async () => {
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 50));
	});
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
	});
};

test("a removed member option is left out of a whole definition", async () => {
	render(
		<EditMember
			member={member}
			groups={[group]}
			onClose={vi.fn()}
			onDone={vi.fn()}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: /^Remove .*user\.note/ }),
	);
	await save();
	expect(writes).toHaveLength(1);
	expect(writes[0]?.method).toBe("PUT");
	expect(writes[0]?.headers.get("If-Match")).toBe("abc");
	expect(writes[0]?.body).toEqual({
		description: "",
		failure_domain: "default",
		roles: ["database"],
		groups: ["default"],
		config: { "scheduler.instance": "manual" },
	});
});

const openGroup = () =>
	render(
		<GroupDialog
			target={{ group }}
			members={[member]}
			onClose={vi.fn()}
			onDone={vi.fn()}
		/>,
	);

test("a removed group option is left out of a whole definition", async () => {
	openGroup();
	fireEvent.click(
		await screen.findByRole("button", { name: /^Remove .*user\.note/ }),
	);
	await save();
	expect(writes).toHaveLength(1);
	expect(writes[0]?.method).toBe("PUT");
	expect(writes[0]?.body).toEqual({
		description: "",
		members: ["ms-a2"],
		config: {},
	});
});

test("a member is not taken out of its only group", async () => {
	openGroup();
	fireEvent.click(await screen.findByRole("checkbox", { name: "ms-a2" }));
	await save();
	expect(writes).toHaveLength(0);
	expect(screen.getByRole("alert").textContent).toBe(
		"ms-a2 needs at least one group.",
	);
});
