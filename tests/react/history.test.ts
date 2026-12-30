// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { afterEach, expect, test, vi } from "vitest";
import { readHistoryStatus, repairHistory } from "@/activity/history-api";

/** A cluster whose certificate changed after Prometheus was set up. */
function serve() {
	const files: Record<string, string> = {
		"/prometheus/server.crt": "old",
		"/prometheus/prometheus.yml": 'targets: ["10.0.0.1:8443"]',
	};
	const commands: unknown[] = [];
	const answers: Record<string, unknown> = {
		"/1.0": {
			environment: {
				certificate: "new",
				server_name: "one",
				server_clustered: true,
			},
			api_extensions: ["instance_oci"],
		},
		"/1.0/cluster/members": [
			{ url: "https://10.0.0.2:8443" },
			{ url: "https://10.0.0.1:8443" },
		],
		"/1.0/instances": ["/1.0/instances/incus-ui-history"],
		"/1.0/instances/incus-ui-history/state": { status: "Running" },
	};
	vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
		const url = new URL(input, "http://localhost");
		if (url.pathname.endsWith("/files")) {
			const path = url.searchParams.get("path") ?? "";
			if (init.method === "POST") files[path] = String(init.body);
			else
				return path in files
					? new Response(files[path])
					: new Response("{}", { status: 404 });
		}
		if (url.pathname.endsWith("/exec"))
			commands.push(JSON.parse(String(init.body)).command);
		return Response.json({
			type: "sync",
			metadata: answers[url.pathname] ?? null,
		});
	});
	return { files, commands };
}

afterEach(() => vi.unstubAllGlobals());

test("a changed certificate is noticed and repaired without a restart", async () => {
	const { files, commands } = serve();
	expect((await readHistoryStatus()).outdated).toBe(true);
	await repairHistory();
	expect(files["/prometheus/server.crt"]).toBe("new");
	expect(files["/prometheus/prometheus.yml"]).toContain(
		'targets: ["10.0.0.1:8443","10.0.0.2:8443"]',
	);
	expect(files["/prometheus/prometheus.yml"]).toContain(
		'server_name: "127.0.0.1"',
	);
	expect(commands).toHaveLength(1);
	expect((await readHistoryStatus()).outdated).toBe(false);
});
