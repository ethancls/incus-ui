// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { readClustering, readMembers } from "@/cluster/api";
import { request } from "@/monitoring/api";
import { patch } from "./editing/api.ts";

export const BUCKETS_KEY = "core.storage_buckets_address";

/** Drivers whose buckets Incus serves itself; Ceph has its own gateway. */
const LOCAL = ["dir", "btrfs", "zfs", "lvm"];

export interface Listener {
	/** Empty on a server that is not clustered. */
	member: string;
	online: boolean;
	address: string;
	proposed: string;
}

interface Server {
	config?: Record<string, string>;
	environment?: { addresses?: string[] };
}

/** The host of an address with or without a port, IPv6 kept in brackets. */
const host = (address = "") =>
	/^\[.*\]$|^[^:]*(:\d*)?$|\]:\d*$/.test(address)
		? address.replace(/:\d*$/, "")
		: `[${address}]`;

export const isWildcard = (address: string) =>
	["", "[::]", "0.0.0.0"].includes(host(address));

/** The member's own address, since the S3 URL repeats what Incus listens on. */
export function proposal({ config = {}, environment }: Server): string {
	const own = [
		config["core.https_address"],
		config["cluster.https_address"],
		environment?.addresses?.[0],
	].find((address) => address && !isWildcard(address));
	return own ? `${host(own)}:8555` : "";
}

/** Undefined when Incus serves no S3 for this pool, or hides its settings. */
export async function readListeners(
	pool: string,
	signal: AbortSignal,
): Promise<Listener[] | undefined> {
	const { metadata } = await request<{ driver: string }>(
		`/1.0/storage-pools/${encodeURIComponent(pool)}`,
		{ signal },
	);
	if (!LOCAL.includes(metadata.driver)) return undefined;
	const { clustered } = await readClustering(signal);
	const members = clustered
		? (await readMembers(signal)).map((member) => ({
				member: member.server_name,
				online: member.status !== "Offline",
			}))
		: [{ member: "", online: true }];
	const listeners = await Promise.all(
		members.map(async ({ member, online }) => {
			if (!online) return { member, online, address: "", proposed: "" };
			const target = member ? `?target=${encodeURIComponent(member)}` : "";
			const server = (await request<Server>(`/1.0${target}`, { signal }))
				.metadata;
			if (!server.config) return undefined;
			return {
				member,
				online,
				address: server.config[BUCKETS_KEY] ?? "",
				proposed: proposal(server),
			};
		}),
	);
	return listeners.every((item) => item !== undefined) ? listeners : undefined;
}

/** The setting is local to a member, so each one is patched on its own. */
export const setListener = (member: string, address: string) =>
	patch(member ? `/1.0?target=${encodeURIComponent(member)}` : "/1.0", {
		config: { [BUCKETS_KEY]: address },
	});
