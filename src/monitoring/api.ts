// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { rightsRefused } from "@/auth/rights";
import { translate } from "@/i18n";
import type { ResourceScope } from "../../shared/data/src/index.ts";

export interface InstanceState {
	status: string;
	cpu?: { usage: number; allocated_time?: number } | null;
	memory?: { usage: number; total: number } | null;
	network?: Record<
		string,
		{
			type: string;
			addresses: { family: string; address: string; scope: string }[];
			counters: { bytes_received: number; bytes_sent: number };
		}
	> | null;
}

export interface Instance {
	name: string;
	project: string;
	type: "container" | "virtual-machine";
	status: string;
	/** Incus deletes it as soon as it stops. */
	ephemeral?: boolean;
	created_at: string;
	config: Record<string, string>;
	expanded_config?: Record<string, string>;
	expanded_devices?: Record<string, Record<string, string>>;
	state?: InstanceState | null;
}

/** Containers the interface keeps on the server for logs, operations and history. */
const INTERNAL_INSTANCES = [
	"incus-ui-logs",
	"incus-ui-ops",
	"incus-ui-history",
];

export const isInternalInstance = (instance: {
	name: string;
	project?: string;
}) =>
	(!instance.project || instance.project === "default") &&
	INTERNAL_INSTANCES.includes(instance.name);

export interface HostResources {
	cpu: { total: number };
	memory: { used: number; total: number };
}

export interface StoragePool {
	name: string;
	driver: string;
	used?: number;
	total?: number;
}

export interface ServerInfo {
	name: string;
	version: string;
	os: string;
}

/** The request may have gone through: only its answer is missing. */
export class Unreachable extends Error {}

/** Incus understood and said no: the account or the project does not allow it. */
export class Refused extends Error {}

/** The failure an answer of Incus stands for. */
export const answerError = (status: number, reason?: string) =>
	new (status === 403 ? Refused : Error)(
		reason || translate("Incus answered {status}.", { status }),
	);

const unreachable = () =>
	new Unreachable(translate("The server could not be reached."));

export async function request<T>(
	path: string,
	init: RequestInit = {},
): Promise<{ metadata: T; operation?: string }> {
	let response: Response;
	try {
		response = await fetch(path, {
			credentials: "include",
			cache: "no-store",
			...init,
		});
	} catch (cause) {
		if (cause instanceof DOMException && cause.name === "AbortError")
			throw cause;
		throw unreachable();
	}
	const body = await response.json().catch(() => undefined);
	init.signal?.throwIfAborted();
	if (response.status === 403 && init.method && init.method !== "GET")
		rightsRefused();
	if (response.ok && !body) throw unreachable();
	if (!response.ok || !body || body.type === "error")
		throw answerError(response.status, body?.error);
	return body;
}

export interface Operation {
	status_code: number;
	description?: string;
	err?: string;
	metadata?: Record<string, unknown> | null;
}

const RECONNECT_MS = 1000;
const RECONNECT_LIMIT = 30;

/**
 * Follows an operation to its end and throws the refusal of Incus.
 * Incus forgets a finished operation after five seconds, so a request always waits for it.
 */
export async function follow(
	operation: string,
	onProgress?: (current: Operation) => void,
): Promise<Operation> {
	const [url, query] = operation.split("?");
	const wait = `${url}/wait?timeout=${onProgress ? 1 : 30}${query ? `&${query}` : ""}`;
	let lost = 0;
	for (;;) {
		let current: Operation;
		try {
			current = (await request<Operation>(wait)).metadata;
			lost = 0;
		} catch (cause) {
			if (!(cause instanceof Unreachable) || ++lost > RECONNECT_LIMIT)
				throw cause;
			await new Promise((done) => setTimeout(done, RECONNECT_MS));
			continue;
		}
		if (current.status_code < 200) {
			onProgress?.(current);
			continue;
		}
		if (current.status_code !== 200)
			throw new Error(
				current.err || translate("The operation did not finish."),
			);
		return current;
	}
}

export async function readInstances(
	scope: ResourceScope,
	signal: AbortSignal,
): Promise<Instance[]> {
	const query = new URLSearchParams({ recursion: "2" });
	if (scope.allProjects) query.set("all-projects", "true");
	else if (scope.project) query.set("project", scope.project);
	const { metadata } = await request<Instance[] | null>(
		`/1.0/instances?${query}`,
		{ signal },
	);
	return Array.isArray(metadata)
		? metadata.filter((item) => typeof item === "object" && item !== null)
		: [];
}

export async function readServer(signal: AbortSignal): Promise<ServerInfo> {
	const { metadata } = await request<{
		environment?: Record<string, string>;
	}>("/1.0", { signal });
	const environment = metadata.environment ?? {};
	return {
		name: environment.server_name ?? "",
		version: environment.server_version ?? "",
		os: [environment.os_name, environment.os_version].filter(Boolean).join(" "),
	};
}

export async function readResources(
	signal: AbortSignal,
): Promise<HostResources> {
	return (await request<HostResources>("/1.0/resources", { signal })).metadata;
}

export async function readPools(signal: AbortSignal): Promise<StoragePool[]> {
	const { metadata } = await request<{ name: string; driver: string }[] | null>(
		"/1.0/storage-pools?recursion=1",
		{ signal },
	);
	return Promise.all(
		(metadata ?? []).map(async ({ name, driver }) => {
			try {
				const { metadata: usage } = await request<{
					space: { used: number; total: number };
				}>(`/1.0/storage-pools/${encodeURIComponent(name)}/resources`, {
					signal,
				});
				return { name, driver, ...usage.space };
			} catch {
				return { name, driver };
			}
		}),
	);
}

export type InstanceAction = "start" | "stop" | "restart" | "unfreeze";

export type BulkAction = InstanceAction | "freeze";

export async function changeInstancesState(
	project: string,
	action: BulkAction,
): Promise<void> {
	const { operation } = await request<unknown>(
		`/1.0/instances?project=${encodeURIComponent(project)}`,
		{
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ state: { action, timeout: 30 } }),
		},
	);
	if (operation) await follow(operation);
}
