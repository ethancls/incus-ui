// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, expect, test, vi } from "vitest";

vi.mock("@tanstack/react-router", async (original) => ({
	...(await original<typeof import("@tanstack/react-router")>()),
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
	useBlocker: () => ({ status: "idle" }),
}));
vi.mock("@/router", () => ({ getRouter: () => ({}) }));

import type { ServerState } from "../../src/access/api.ts";
import { type GroupAccess, writeScriptlet } from "../../src/access/groups.ts";
import { SignInSetup } from "../../src/access/setup.tsx";
import { KeptLogs } from "../../src/activity/logs.tsx";
import {
	logsExposed,
	readLogsStatus,
	setUpLogs,
} from "../../src/activity/logs-api.ts";

const logger = (key: string) => `logging.incus-ui-logs.${key}`;
const former = {
	[logger("target.type")]: "loki",
	[logger("target.address")]: "https://10.0.0.1:3100/former-secret",
	[logger("target.ca_cert")]: "former certificate",
	[logger("types")]: "lifecycle,logging",
};
const formerLoki = "http_path_prefix: /former-secret";

/** An Incus whose logs were set up when their address was the secret. */
function serve({
	broken,
	deaf = () => false,
}: {
	broken?: "port" | "loki";
	/** Members that stay silent, by how many times the logger was set. */
	deaf?: (member: string, set: number) => boolean;
} = {}) {
	const members = ["one", "two"];
	let set = 0;
	/** Members without a logger for a moment, which makes them listen again. */
	let removed = false;
	const heard = new Set<string>();
	const config: Record<string, string> = { ...former };
	const files: Record<string, string> = {
		"incus-ui-logs/loki/loki.yaml": formerLoki,
		"incus-ui-logs/loki/server.crt": "loki certificate",
		"incus-ui-history/prometheus/logs-address":
			"https://10.0.0.1:3100/former-secret",
	};
	const root = { type: "disk", path: "/", pool: "default" };
	const instances: Record<string, { config: Record<string, string> }> = {
		"incus-ui-history": { config: {} },
		"incus-ui-logs": { config: { "user.incus-ui.retention": "30d" } },
		"incus-ui-ops": { config: {} },
	};
	const certificates = [
		{ name: "incus-ui-ops", type: "client", fingerprint: "former" },
	];
	/** Everything asked of Incus, without what goes into a file or a setting. */
	const asked: string[] = [];
	const order: string[] = [];
	const running = { loki: formerLoki };
	const ok = (metadata: unknown = null) =>
		Response.json({ type: "sync", metadata });
	vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
		const url = new URL(input, "http://localhost");
		const { pathname } = url;
		const method = init.method ?? "GET";
		const body = () => JSON.parse(String(init.body));
		asked.push(input);
		if (pathname === "/1.0") {
			if (method !== "PATCH")
				return ok({
					environment: {
						certificate: "incus",
						server_name: "one",
						server_clustered: true,
					},
					config: { ...config },
				});
			if (body().config[logger("target.type")]) {
				expect(removed).toBe(true);
				set++;
				order.push("logger");
			} else removed = true;
			for (const [key, value] of Object.entries<string>(body().config))
				if (value) config[key] = value;
				else delete config[key];
			return ok();
		}
		if (pathname === "/1.0/cluster/members")
			return ok([
				...members.map((server_name) => ({ server_name, status: "Online" })),
				{ server_name: "three", status: "Offline" },
			]);
		if (pathname === "/1.0/cluster/members/one")
			return ok({ url: "https://10.0.0.1:8443" });
		if (pathname === "/1.0/projects") return ok([{ name: "default" }]);
		if (pathname === "/1.0/certificates") {
			if (method === "POST")
				certificates.push({ ...body(), fingerprint: "unknown" });
			return ok(certificates);
		}
		if (pathname.startsWith("/1.0/certificates/")) {
			if (method === "DELETE")
				order.push(`remove ${pathname.split("/").at(-1)}`);
			else
				for (const member of members) if (!deaf(member, set)) heard.add(member);
			return ok();
		}
		if (pathname === "/1.0/instances")
			return ok(Object.keys(instances).map((name) => `/1.0/instances/${name}`));
		const [, , , name = "", part] = pathname.split("/");
		if (part === "files") {
			const path = name + url.searchParams.get("path");
			if (method === "POST") {
				files[path] = String(init.body);
				return ok();
			}
			return path in files
				? new Response(files[path])
				: new Response("{}", { status: 404 });
		}
		if (part === "state") {
			if (method === "PUT") {
				order.push(`${body().action} ${name}`);
				if (name === "incus-ui-logs")
					running.loki = files["incus-ui-logs/loki/loki.yaml"] ?? "";
			}
			return ok({ status: "Running" });
		}
		if (part === "exec") {
			asked.push(String(init.body));
			return ok({});
		}
		if (method === "PATCH") {
			if (broken === "port" && body().devices?.gateway)
				return Response.json(
					{ type: "error", error: "Address already in use" },
					{ status: 500 },
				);
			Object.assign(instances[name]?.config ?? {}, body().config);
			return ok();
		}
		return ok({
			...instances[name],
			location: "one",
			expanded_devices: { root },
		});
	});
	// What a command answers, as Incus gives it at the end of an operation.
	const real = globalThis.fetch;
	vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
		if (input.includes("/operations/"))
			return ok({
				status_code: 200,
				metadata: { return: 0, output: { "1": "/1.0/answer" } },
			});
		if (input.startsWith("/1.0/answer"))
			return new Response(
				broken === "loki" && running.loki !== formerLoki
					? ""
					: JSON.stringify({
							status: "success",
							data: {
								result: [...heard].map((instance) => ({
									stream: { instance },
									values: [],
								})),
							},
						}),
			);
		const answer = await real(input, init);
		return input.includes("/exec?")
			? Response.json({
					type: "async",
					metadata: null,
					operation: "/1.0/operations/one",
				})
			: answer;
	});
	return { config, files, asked, order, running };
}

beforeEach(() => {
	const wait = globalThis.setTimeout;
	vi.stubGlobal("setTimeout", (task: () => void, delay?: number) =>
		wait(task, delay === 2000 ? 0 : delay),
	);
});

test("an address that opens the logs is recognised", () => {
	expect(logsExposed(former)).toBe(true);
	expect(
		logsExposed({ [logger("target.address")]: "https://10.0.0.1:3101" }),
	).toBe(false);
	expect(logsExposed({})).toBe(false);
	expect(logsExposed()).toBe(false);
});

test("renewing moves the secret from the address to the password", async () => {
	const { config, files, asked, order, running } = serve();
	expect(await readLogsStatus()).toMatchObject({ exposed: true });
	await setUpLogs();

	const password = config[logger("target.password")] ?? "";
	expect(password).toMatch(/^[0-9a-f]{64}$/);
	expect(config[logger("target.username")]).toBe("incus");
	expect(config[logger("target.address")]).toBe("https://10.0.0.1:3101");
	// The gateway answers before Incus uses it, and Loki changes last.
	expect(order.slice(0, 3)).toEqual([
		"restart incus-ui-ops",
		"logger",
		"restart incus-ui-logs",
	]);
	expect(order).toContain("remove former");
	expect(running.loki).toContain("RequireAndVerifyClientCert");
	expect(running.loki).toContain("retention_period: 30d");
	expect(running.loki).not.toContain("former-secret");
	expect(files["incus-ui-logs/loki/gateway.crt"]).toBe(
		config[logger("target.ca_cert")],
	);
	expect(files["incus-ui-ops/root/loki-address"]).toBe("https://10.0.0.1:3100");
	expect(files["incus-ui-history/prometheus/logs-address"]).toBe(
		"https://10.0.0.1:3101",
	);
	const access = btoa(`incus:${password}`);
	expect(files["incus-ui-ops/root/access"]).toBe(access);
	expect(files["incus-ui-history/prometheus/logs-access"]).toBe(access);
	// Incus keeps the commands it ran and the addresses it was asked for.
	for (const secret of [password, access, "former-secret"])
		expect(asked.join("\n")).not.toContain(secret);
	expect(await readLogsStatus()).toMatchObject({
		exposed: false,
		outdated: false,
	});

	const renewed = { ...config };
	await setUpLogs("7d");
	expect(config).toEqual(renewed);
});

test.each([
	"port",
	"loki",
] as const)("a failure of the %s leaves the former access in place", async (broken) => {
	const { config, files, running } = serve({ broken });
	const failure = await setUpLogs().catch((cause: Error) => cause.message);
	expect(failure).toContain("The previous access stays in place.");
	expect(failure).not.toContain("former-secret");
	expect(config).toEqual(former);
	expect(running.loki).toBe(formerLoki);
	if (broken === "loki")
		expect(files["incus-ui-ops/root/loki-address"]).toBe(
			"https://10.0.0.1:3100/former-secret",
		);
	expect(await readLogsStatus()).toMatchObject({ exposed: true });
});

test("a member that stopped listening is woken up", async () => {
	const { config, order } = serve({
		deaf: (member, set) => member === "two" && set < 2,
	});
	await setUpLogs();
	expect(order.filter((step) => step === "logger")).toHaveLength(2);
	expect(logsExposed(config)).toBe(false);
	expect(await readLogsStatus()).toMatchObject({ outdated: false });
});

test("a member that stays silent is named, and the setup is not done", async () => {
	const { config } = serve({ deaf: (member) => member === "two" });
	await expect(setUpLogs()).rejects.toThrow("No logs arrive from two.");
	// The address is no longer a secret all the same.
	expect(logsExposed(config)).toBe(false);
	expect(await readLogsStatus()).toMatchObject({
		exposed: false,
		outdated: true,
	});
});

test("the page asks to renew, and one click does it", async () => {
	const { config } = serve();
	render(<KeptLogs ready />);
	await screen.findByText("Access to the logs must be renewed.");
	fireEvent.click(screen.getByRole("button", { name: "Renew" }));
	await vi.waitFor(() => expect(logsExposed(config)).toBe(false));
	await vi.waitFor(() =>
		expect(screen.queryByText("Access to the logs must be renewed.")).toBe(
			null,
		),
	);
	expect(screen.queryByRole("button", { name: "Repair" })).toBe(null);
});

const readers: GroupAccess = { claim: "groups", standard: true, rules: [] };
const nobody: GroupAccess = {
	claim: "groups",
	standard: false,
	rules: [
		{ group: "ops", role: "admin" },
		{ group: "web", role: "viewer", project: "web" },
	],
};

test.each([
	["readers of everything and a former address", readers, former, true],
	["readers of one project only", nobody, former, false],
	[
		"a renewed address",
		readers,
		{ [logger("target.address")]: "https://10.0.0.1:3101" },
		false,
	],
])("access settings with %s", (_, access, logs, warned) => {
	render(
		<SignInSetup
			server={
				{
					config: {
						...logs,
						"oidc.issuer": "https://id.test",
						"oidc.client.id": "incus",
						"oidc.scopes": "openid",
						"authorization.client.oidc": "scriptlet",
						"authorization.scriptlet": writeScriptlet(access),
					},
				} as unknown as ServerState
			}
			etag=""
			projects={[]}
			onDirty={() => {}}
			onAdvanced={() => {}}
			onReload={() => {}}
		/>,
	);
	expect(!!screen.queryByText("Renew access to the logs first")).toBe(warned);
});
