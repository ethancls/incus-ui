// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import { request } from "@/monitoring/api";

export interface KeyInfo {
	name: string;
	hint: string;
}

type Configs = Record<
	string,
	Record<string, { keys: Record<string, { shortdesc?: string }>[] }>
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
				const found = new Map<string, string>();
				const match = (pattern: string, name: string) =>
					pattern.endsWith("*")
						? name.startsWith(pattern.slice(0, -1))
						: name === pattern;
				for (const wish of wanted.split(" ").filter(Boolean)) {
					const [group, part = "*"] = wish.split(":");
					const sections = Object.entries(configs)
						.filter(([name]) => match(group, name))
						.flatMap(([, value]) => Object.entries(value))
						.filter(([name]) => match(part, name));
					for (const [, section] of sections)
						for (const entry of section.keys)
							for (const [key, info] of Object.entries(entry))
								if (!key.includes("*") && !key.startsWith("volatile."))
									found.set(key, info.shortdesc ?? "");
				}
				setKeys(
					[...found]
						.sort(([a], [b]) => a.localeCompare(b))
						.map(([name, hint]) => ({ name, hint })),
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
