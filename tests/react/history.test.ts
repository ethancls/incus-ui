// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { afterEach, expect, test, vi } from "vitest";
import { readHistoryStatus, repairHistory } from "@/activity/history-api";
import { toPoints } from "@/activity/past";
import { withDisk } from "../../src/instance/history.ts";

/** A cluster whose certificate changed after Prometheus was set up. */
function serve() {
	const files: Record<string, string> = {
		"/prometheus/server.crt": "old",
		"/prometheus/prometheus.yml": 'targets: ["10.0.0.1:8443"]',
	};
	const commands: unknown[] = [];
	const config: Record<string, string> = {};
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
		"/1.0/instances/incus-ui-history": { config },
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
		if (init.method === "PATCH")
			Object.assign(config, JSON.parse(String(init.body)).config);
		if (init.method === "PUT")
			commands.push(JSON.parse(String(init.body)).action);
		return Response.json({
			type: "sync",
			metadata: answers[url.pathname] ?? null,
		});
	});
	return { files, commands };
}

afterEach(() => vi.unstubAllGlobals());

test("a changed certificate is noticed and repaired", async () => {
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
	expect(commands).toEqual(["restart"]);
	expect((await readHistoryStatus()).outdated).toBe(false);

	await repairHistory("30d");
	expect(files["/prometheus/run.sh"]).toContain("retention.time=30d");
	expect(await readHistoryStatus()).toMatchObject({
		outdated: false,
		retention: "30d",
	});
	await repairHistory();
	expect((await readHistoryStatus()).retention).toBe("30d");
});

test("stored series are read for one instance or added up", () => {
	const series = (scale: number) => ({
		data: {
			result: [
				{ metric: { project: "a", name: "x" }, values: [[60, `${scale}`]] },
				{ metric: { project: "b", name: "x" }, values: [[60, "5"]] },
			] as { metric: object; values: [number, string][] }[],
		},
	});
	const file = {
		cpu: series(1),
		memory: series(2),
		received: series(3),
		sent: series(4),
	};
	expect(toPoints(file, ({ project }) => project === "a")).toEqual([
		{ time: 60_000, cpu: 1, memory: 2, received: 3, sent: 4 },
	]);
	expect(toPoints(file, () => true)[0]?.cpu).toBe(6);
});

test("the disk joins stored usage without going past its end", () => {
	expect(
		withDisk(
			[{ time: 10, cpu: 1 }],
			[
				{ time: 5, cpu: 9, disk: 2 },
				{ time: 20, disk: 3 },
			],
		),
	).toEqual([
		{ time: 5, disk: 2 },
		{ time: 10, cpu: 1 },
	]);
});
