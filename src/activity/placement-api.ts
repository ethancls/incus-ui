// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { readClustering, readMembers } from "@/cluster/api";
import { request } from "@/monitoring/api";
import { PROJECT, run } from "./history-api.ts";

/** Where a container of this interface runs and what it may use. */
export interface Placement {
	/** Nothing outside a cluster. */
	member?: string;
	pool?: string;
	memory: string;
}

export const DEFAULT_MEMORY = "512MiB";

export interface Places {
	/** Empty outside a cluster. */
	members: { name: string; online: boolean }[];
	/** Free bytes by member, under an empty name outside a cluster. */
	pools: { name: string; free: Record<string, number | undefined> }[];
}

export async function readPlaces(signal: AbortSignal): Promise<Places> {
	const [{ clustered }, { metadata: pools }] = await Promise.all([
		readClustering(),
		request<{ name: string; locations?: string[] | null }[] | null>(
			"/1.0/storage-pools?recursion=1",
			{ signal },
		),
	]);
	const members = (clustered ? await readMembers(signal) : []).map(
		({ server_name, status }) => ({
			name: server_name,
			online: status === "Online",
		}),
	);
	const free = async (pool: string, member: string) => {
		const target = member && `?target=${encodeURIComponent(member)}`;
		try {
			const { metadata } = await request<{
				space: { used: number; total: number };
			}>(`/1.0/storage-pools/${encodeURIComponent(pool)}/resources${target}`, {
				signal,
			});
			return metadata.space.total - metadata.space.used;
		} catch {
			// An offline member does not answer; its space stays unknown.
			return undefined;
		}
	};
	return {
		members,
		pools: await Promise.all(
			(pools ?? []).map(async ({ name, locations }) => ({
				name,
				free: Object.fromEntries(
					await Promise.all(
						(clustered ? (locations ?? []) : [""]).map(
							async (member) => [member, await free(name, member)] as const,
						),
					),
				),
			})),
		),
	};
}

/** The pool with the most free space, on one member or on any that answers. */
export function roomiest(
	{ members, pools }: Places,
	on?: string,
): Pick<Placement, "member" | "pool"> {
	const online = new Set(
		members.length
			? members.filter((member) => member.online).map(({ name }) => name)
			: [""],
	);
	const [best] = pools
		.flatMap(({ name, free }) =>
			Object.entries(free).map(([member, bytes = -1]) => ({
				member,
				pool: name,
				bytes,
			})),
		)
		.filter(({ member }) => (on ? member === on : online.has(member)))
		.sort((a, b) => b.bytes - a.bytes);
	return { member: best?.member || undefined, pool: best?.pool };
}

interface Container {
	location: string;
	config: Record<string, string>;
	expanded_devices?: Record<string, Record<string, string>> | null;
}

export async function readPlacement(
	name: string,
	signal?: AbortSignal,
): Promise<Placement> {
	const { metadata } = await request<Container>(
		`/1.0/instances/${name}?${PROJECT}`,
		{ signal },
	);
	const root = Object.values(metadata.expanded_devices ?? {}).find(
		({ type, path }) => type === "disk" && path === "/",
	);
	return {
		// A server on its own answers "none".
		member: metadata.location === "none" ? undefined : metadata.location,
		pool: root?.pool,
		memory: metadata.config["limits.memory"] ?? "",
	};
}

/** Creates a container from an image of Docker Hub where it was asked to run. */
export const createContainer = (
	name: string,
	description: string,
	image: string,
	{ member, pool, memory }: Placement,
) =>
	run(
		`/1.0/instances?${PROJECT}${member ? `&target=${encodeURIComponent(member)}` : ""}`,
		"POST",
		{
			name,
			type: "container",
			description,
			config: { "limits.memory": memory, "boot.autostart": "true" },
			...(pool && { devices: { root: { type: "disk", path: "/", pool } } }),
			source: {
				type: "image",
				mode: "pull",
				protocol: "oci",
				server: "https://docker.io",
				alias: image,
			},
		},
	);

/** Moves a container with its data; `start` runs even if the move failed. */
export async function changePlacement(
	name: string,
	from: Placement,
	to: Placement,
	start: () => Promise<void>,
): Promise<void> {
	const url = `/1.0/instances/${name}`;
	if (to.memory !== from.memory)
		await run(`${url}?${PROJECT}`, "PATCH", {
			config: { "limits.memory": to.memory },
		});
	const elsewhere = to.member !== from.member;
	if (!elsewhere && to.pool === from.pool) return;
	const { metadata } = await request<{ status: string }>(
		`${url}/state?${PROJECT}`,
	);
	if (metadata.status === "Running")
		await run(`${url}/state?${PROJECT}`, "PUT", {
			action: "stop",
			timeout: 30,
		});
	try {
		const target =
			elsewhere && to.member ? `&target=${encodeURIComponent(to.member)}` : "";
		await run(`${url}?${PROJECT}${target}`, "POST", {
			name,
			migration: true,
			live: false,
			...(to.pool !== from.pool && { pool: to.pool }),
		});
	} finally {
		await start();
	}
}
