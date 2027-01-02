// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { vi } from "vitest";
import { incusRoles } from "./incus-roles.ts";

export type Held = keyof typeof incusRoles.allowed;

const own = {
	"features.images": "true",
	"features.profiles": "true",
	"features.networks": "true",
	"features.networks.zones": "true",
	"features.storage.volumes": "true",
	"features.storage.buckets": "true",
};

/** What the model of Incus answers about one object, for a role held on the project "web". */
export const grants = (role: Held, object: string, entitlement: string) =>
	!!incusRoles.allowed[role]?.[
		object.replace(/:web(?=\/|$)/, ":PROJECT").replace(/:db(?=\/|$)/, ":q")
	]?.includes(entitlement);

const answer = (status: number, metadata: unknown, error = "") =>
	new Response(
		JSON.stringify(
			status === 200
				? { type: "sync", metadata }
				: { type: "error", error, error_code: status },
		),
		{ status },
	);

const refused = () => answer(403, undefined, "User does not have entitlement");

/** An Incus that holds someone to a role, with the projects "web" and "db". */
export function serveIncus(
	role: Held,
	{
		projects = { web: own, db: own } as Record<string, Record<string, string>>,
		/** OpenFGA refuses every object it was not told about. */
		openfga = false,
		broken = false,
	} = {},
) {
	const asked: { method: string; path: string }[] = [];
	const fetch = vi.fn(async (input: string, init?: RequestInit) => {
		const url = new URL(input, "https://incus.test");
		asked.push({ method: init?.method ?? "GET", path: input });
		if (broken) return answer(500, undefined, "Internal error");
		const project = url.searchParams.get("project") ?? "default";
		if (url.pathname === "/1.0/warnings")
			return grants(role, "server:incus", "can_edit")
				? answer(200, [])
				: refused();
		if (url.pathname === "/1.0/projects")
			return answer(
				200,
				Object.entries(projects)
					.filter(([name]) => grants(role, `project:${name}`, "can_view"))
					.map(([name, config]) => ({ name, config })),
			);
		if (url.pathname.startsWith("/1.0/network-integrations/"))
			return !openfga && grants(role, "network_integration:ovn", "can_view")
				? answer(404, undefined, "Network_integration not found")
				: refused();
		const [, name, sub] =
			url.pathname.match(/^\/1\.0\/instances\/([^/]+)(\/.*)?$/) ?? [];
		if (name) {
			const known = name === "x";
			const needed =
				sub === "/nvram"
					? "can_edit"
					: sub === "/logs/exec-output"
						? "can_exec"
						: "can_view";
			if ((openfga && !known) || !grants(role, `instance:${project}/x`, needed))
				return refused();
			return known
				? answer(200, [])
				: answer(404, undefined, "Instance not found");
		}
		return answer(404, undefined, "not found");
	});
	vi.stubGlobal("fetch", fetch);
	return asked;
}
