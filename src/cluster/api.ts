// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import { json, list, run } from "@/instance/api";
import { request } from "@/monitoring/api";
import { readTagged } from "@/resources/editing/api";

export interface Member {
	server_name: string;
	url: string;
	description: string;
	status: string;
	message: string;
	roles: string[] | null;
	groups: string[] | null;
	config: Record<string, string> | null;
	failure_domain: string;
	architecture: string;
	database: boolean;
}

export interface MemberUsage extends Member {
	instances?: number;
	/** One minute load average. */
	loadAverage?: number;
	threads?: number;
	memory?: { used: number; total: number };
}

export interface Group {
	name: string;
	description: string;
	members: string[] | null;
	config: Record<string, string> | null;
	used_by: string[] | null;
}

export interface Invitation {
	id: string;
	name: string;
	expires?: string;
}

export const segment = encodeURIComponent;
const memberPath = (name: string) => `/1.0/cluster/members/${segment(name)}`;
const groupPath = (name: string) => `/1.0/cluster/groups/${segment(name)}`;

export const readMembers = (signal?: AbortSignal) =>
	list<Member>("/1.0/cluster/members?recursion=1", signal);

export const readGroups = (signal?: AbortSignal) =>
	list<Group>("/1.0/cluster/groups?recursion=1", signal);

export const readMember = (name: string, signal?: AbortSignal) =>
	readTagged<Member>(memberPath(name), signal);

export const readGroup = (name: string, signal?: AbortSignal) =>
	readTagged<Group>(groupPath(name), signal);

/** A member that does not answer keeps its row, without figures. */
export async function readUsage(signal: AbortSignal): Promise<MemberUsage[]> {
	const [members, instances] = await Promise.all([
		readMembers(signal),
		list<{ location: string }>(
			"/1.0/instances?recursion=1&all-projects=true",
			signal,
		).catch(() => undefined),
	]);
	return Promise.all(
		members.map(async (member) => {
			const usage: MemberUsage = {
				...member,
				instances: instances?.filter(
					(item) => item.location === member.server_name,
				).length,
			};
			if (member.status === "Offline") return usage;
			const [state, resources] = await Promise.allSettled([
				request<{ sysinfo?: { load_averages?: number[] } }>(
					`${memberPath(member.server_name)}/state`,
					{ signal },
				),
				request<{
					cpu: { total: number };
					memory: { used: number; total: number };
				}>(`/1.0/resources?target=${segment(member.server_name)}`, { signal }),
			]);
			if (state.status === "fulfilled")
				usage.loadAverage = state.value.metadata.sysinfo?.load_averages?.[0];
			if (resources.status === "fulfilled") {
				usage.threads = resources.value.metadata.cpu.total;
				usage.memory = resources.value.metadata.memory;
			}
			return usage;
		}),
	);
}

export type MemberChange = Pick<
	Member,
	"config" | "description" | "failure_domain" | "groups" | "roles"
>;

const tagged = (path: string, method: string, body: unknown, etag = "") =>
	run(path, {
		...json(method, body),
		headers: {
			"Content-Type": "application/json",
			...(etag && { "If-Match": etag }),
		},
	});

export const putMember = (name: string, change: MemberChange, etag = "") =>
	tagged(memberPath(name), "PUT", change, etag);

export const patchMember = (
	name: string,
	change: Partial<MemberChange>,
	etag = "",
) => tagged(memberPath(name), "PATCH", change, etag);

export const renameMember = (name: string, next: string) =>
	run(memberPath(name), json("POST", { server_name: next }));

export const changeMemberState = (
	name: string,
	action: "evacuate" | "restore",
	mode?: string,
) =>
	run(
		`${memberPath(name)}/state`,
		json("POST", { action, ...(mode && { mode }) }),
	);

export const removeMember = (name: string, force: boolean) =>
	run(`${memberPath(name)}${force ? "?force=1" : ""}`, { method: "DELETE" });

/** The token is what `incus admin init` asks for on the joining server. */
export async function createJoinToken(name: string): Promise<string> {
	const { metadata } = await request<{
		metadata: {
			serverName: string;
			fingerprint: string;
			addresses: string[];
			secret: string;
			expiresAt: string;
		};
	}>("/1.0/cluster/members", json("POST", { server_name: name }));
	const token = metadata.metadata;
	return btoa(
		JSON.stringify({
			server_name: token.serverName,
			fingerprint: token.fingerprint,
			addresses: token.addresses,
			secret: token.secret,
			expires_at: token.expiresAt,
		}),
	);
}

export async function readInvitations(
	signal?: AbortSignal,
): Promise<Invitation[]> {
	const { metadata } = await request<
		Record<
			string,
			{ id: string; class: string; metadata?: Record<string, unknown> }[]
		>
	>("/1.0/operations?recursion=1&all-projects=true", { signal });
	return (metadata.running ?? [])
		.filter((item) => item.class === "token" && item.metadata?.serverName)
		.map(({ id, metadata }) => ({
			id,
			name: String(metadata?.serverName),
			expires: metadata?.expiresAt as string | undefined,
		}));
}

export const revokeInvitation = (id: string) =>
	request(`/1.0/operations/${segment(id)}`, { method: "DELETE" });

export const createGroup = (group: Omit<Group, "used_by">) =>
	run("/1.0/cluster/groups", json("POST", group));

export const putGroup = (
	name: string,
	group: Omit<Group, "name" | "used_by">,
	etag = "",
) => tagged(groupPath(name), "PUT", group, etag);

export const patchGroup = (
	name: string,
	change: Partial<Omit<Group, "name" | "used_by">>,
	etag = "",
) => tagged(groupPath(name), "PATCH", change, etag);

export const renameGroup = (name: string, next: string) =>
	run(groupPath(name), json("POST", { name: next }));

export const deleteGroup = (name: string) =>
	run(groupPath(name), { method: "DELETE" });

export const updateCertificate = (certificate: string, key: string) =>
	run(
		"/1.0/cluster/certificate",
		json("PUT", {
			cluster_certificate: certificate,
			cluster_certificate_key: key,
		}),
	);

export interface MemberConfigKey {
	entity: string;
	name: string;
	key: string;
	value: string;
	description: string;
}

export interface ClusterConfiguration {
	enabled: boolean;
	server_name: string;
	member_config?: MemberConfigKey[] | null;
}

export interface Standalone {
	clustered: boolean;
	name: string;
	address: string;
	cluster?: ClusterConfiguration;
}

export async function readClustering(
	signal?: AbortSignal,
): Promise<Standalone> {
	const [{ metadata: cluster }, { metadata: server }] = await Promise.all([
		request<ClusterConfiguration>("/1.0/cluster", { signal }),
		request<{
			config?: Record<string, string>;
			environment?: { server_clustered?: boolean; server_name?: string };
		}>("/1.0", { signal }),
	]);
	return {
		clustered: !!cluster.enabled,
		name: cluster.server_name || server.environment?.server_name || "",
		address: server.config?.["core.https_address"] ?? "",
		cluster,
	};
}

/** Clustering needs one reachable address, so a wildcard or a missing one is not enough. */
export const clusterAddress = (address: string) =>
	address !== "" && !/^(:|0\.0\.0\.0|\[::\])/.test(address);

export const enableClustering = (name: string) =>
	run("/1.0/cluster", json("PUT", { enabled: true, server_name: name }));

let clustering: Promise<Standalone> | undefined;
const listeners = new Set<() => void>();

export function forgetClustering() {
	clustering = undefined;
	for (const listener of listeners) listener();
}

/** Whether the server is clustered; asked once and shared. */
export function useClustered(): boolean {
	const [clustered, setClustered] = useState(false);
	useEffect(() => {
		let mounted = true;
		const read = () => {
			clustering ??= readClustering();
			clustering.then(
				(found) => mounted && setClustered(found.clustered),
				() => {
					clustering = undefined;
				},
			);
		};
		read();
		listeners.add(read);
		return () => {
			mounted = false;
			listeners.delete(read);
		};
	}, []);
	return clustered;
}
