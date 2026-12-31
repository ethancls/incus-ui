// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate } from "@/i18n";
import type { MessageKey } from "@/i18n/en";

const words: Record<string, MessageKey> = {
	custom: "Custom",
	container: "Container",
	"virtual-machine": "Virtual machine",
	image: "Image",
	filesystem: "Filesystem",
	block: "Block",
	iso: "ISO",
	admin: "Administrator",
	"read-only": "Read-only",
	bridge: "Bridge",
	physical: "Physical",
	loopback: "Loopback",
	instance: "Instance",
	network: "Network",
	"network-forward": "Forward",
	"network-load-balancer": "Load balancer",
	uplink: "Uplink",
	static: "Static",
	dynamic: "Dynamic",
};

/** What a type, a content or a role of Incus is called; a name it does not know stays as served. */
export function wordFor(raw: string): string {
	const key = words[raw];
	return key ? translate(key) : raw;
}
