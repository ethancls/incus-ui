// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import { request } from "@/monitoring/api";

export interface KeyInfo {
	name: string;
	hint: string;
	more?: string;
	fallback?: string;
	/** Path of the page about it in the Incus documentation. */
	page: string;
}

const howto: Record<string, string> = {
	network_forward: "howto/network_forwards/",
	network_load_balancer: "howto/network_load_balancers/",
	network_zone: "howto/network_zones/",
	network_integration: "howto/network_integrations/",
	network_address_set: "howto/network_address_sets/",
};

function documentation(group: string) {
	if (howto[group]) return howto[group];
	if (group.startsWith("storage_bucket")) return "howto/storage_buckets/";
	if (group.startsWith("storage_volume_"))
		return `reference/storage_${group.slice(15)}/`;
	if (group === "instance") return "reference/instance_options/";
	if (group === "project") return "reference/projects/";
	return group === "devices" ? "reference/devices/" : `reference/${group}/`;
}

/** Incus writes documentation markup that only its own site renders. */
const plain = (text = "") =>
	text
		.replace(/\{[\w:-]+\}`([^`<]+?)(\s*<[^`]*>)?`/g, "$1")
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replaceAll("`", "");

type Configs = Record<
	string,
	Record<
		string,
		{
			keys: Record<
				string,
				{
					shortdesc?: string;
					longdesc?: string;
					default?: string;
					defaultdesc?: string;
				}
			>[];
		}
	>
>;

let cached: Promise<Configs> | undefined;

const metadata = () => {
	cached ??= request<{ configs: Configs }>("/1.0/metadata/configuration")
		.then(({ metadata }) => metadata.configs)
		.catch((cause) => {
			cached = undefined;
			throw cause;
		});
	return cached;
};

/** The keys Incus documents for "group" or "group:section", where a trailing "*" is a prefix. */
export function useKeys(...groups: string[]): KeyInfo[] {
	const wanted = groups.join(" ");
	const [keys, setKeys] = useState<KeyInfo[]>([]);
	useEffect(() => {
		let live = true;
		metadata().then(
			(configs) => {
				if (!live) return;
				const found = new Map<string, KeyInfo>();
				const match = (pattern: string, name: string) =>
					pattern.endsWith("*")
						? name.startsWith(pattern.slice(0, -1))
						: name === pattern;
				for (const wish of wanted.split(" ").filter(Boolean)) {
					const [group, part = "*"] = wish.split(":");
					for (const [name, value] of Object.entries(configs)) {
						if (!match(group, name)) continue;
						for (const [section, { keys }] of Object.entries(value)) {
							if (!match(part, section)) continue;
							for (const entry of keys)
								for (const [key, info] of Object.entries(entry))
									if (!key.includes("*") && !key.startsWith("volatile."))
										found.set(key, {
											name: key,
											hint: plain(info.shortdesc ?? ""),
											more: info.longdesc ? plain(info.longdesc) : undefined,
											fallback: info.default
												? plain(info.default)
												: info.defaultdesc
													? plain(info.defaultdesc)
													: undefined,
											page: documentation(name),
										});
						}
					}
				}
				setKeys(
					[...found.values()].sort((a, b) => a.name.localeCompare(b.name)),
				);
			},
			// Keys can still be typed by hand.
			() => {},
		);
		return () => {
			live = false;
		};
	}, [wanted]);
	return keys;
}
