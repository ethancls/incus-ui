// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { readClustering, readMembers } from "@/cluster/api";
import { request } from "@/monitoring/api";
import { create, path, type Report } from "./api.ts";

interface Definition {
	name: string;
	config: Record<string, string>;
	[field: string]: unknown;
}

const POOL_KEYS = [
	"source",
	"source.wipe",
	"zfs.pool_name",
	"lvm.thinpool_name",
	"lvm.vg_name",
	"lvm.vg.force_reuse",
];

const NETWORK_KEYS = [
	"parent",
	"bgp.ipv4.nexthop",
	"bgp.ipv6.nexthop",
	"bridge.external_interfaces",
];

/** Whether Incus stores a key for each cluster member instead of once for all of them. */
const perMember = {
	"storage-pools": (key: string, { driver }: Definition) =>
		POOL_KEYS.includes(key) || (key === "size" && driver !== "lvmcluster"),
	networks: (key: string) =>
		NETWORK_KEYS.includes(key) ||
		/^tunnel\.[^.]+\.(interface|local)$/.test(key),
};

/** A cluster wants a pool or a network defined on every member before it is created. */
export async function createOnMembers(
	kind: keyof typeof perMember,
	definition: Definition,
	report: Report,
	query: { project?: string } = {},
): Promise<void> {
	const url = path([kind], query);
	const members = (await readClustering()).clustered ? await readMembers() : [];
	if (!members.length || definition.type === "ovn") {
		await create(url, definition, report);
		return;
	}
	const { name, driver, type, config } = definition;
	const own: Record<string, string> = {};
	const shared: Record<string, string> = {};
	for (const [key, value] of Object.entries(config))
		(perMember[kind](key, definition) ? own : shared)[key] = value;

	const item = path([kind, name], query);
	const existed = await request(item).then(
		() => true,
		() => false,
	);
	let defined = false;
	try {
		for (const { server_name: target } of members) {
			await create(
				path([kind], { ...query, target }),
				{ name, driver, type, config: own },
				report,
			);
			defined = true;
		}
		await create(url, { ...definition, config: shared }, report);
	} catch (cause) {
		// A half-made definition would refuse the next attempt under the same name.
		if (defined && !existed)
			await request(item, { method: "DELETE" }).catch(() => {});
		throw cause;
	}
}
