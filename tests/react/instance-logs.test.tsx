// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { LogsView } from "../../src/instance/logs.tsx";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

async function open(file: string) {
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string) =>
			url.includes(file)
				? new Response("line")
				: Response.json({
						type: "sync",
						status_code: 200,
						metadata: [`/1.0/instances/web/logs/${file}`],
					}),
		),
	);
	render(
		<LogsView
			instance={{ project: "default", name: "web", status: "Running" }}
			onView={vi.fn()}
		/>,
	);
	await screen.findByText("line");
	return screen.queryByRole("button", { name: `Delete ${file}` });
}

test("only the logs Incus lets go can be deleted", async () => {
	expect(await open("lxc.log")).toBeNull();
	cleanup();
	expect(await open("qemu.log")).toBeNull();
	cleanup();
	expect(await open("forkstart.log")).toBeTruthy();
});
