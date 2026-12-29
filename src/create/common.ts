// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useNavigate } from "@tanstack/react-router";
import { path, useList } from "./api.ts";
import { useShowProject } from "./form.tsx";
import { announceCreated, closeCreate } from "./store.ts";

export const NAME = "[a-zA-Z](?:[a-zA-Z0-9\\-]{0,61}[a-zA-Z0-9])?";
export const NAME_HINT = "Letters, digits and hyphens, starting with a letter";

export const gibibytes = (value: string) =>
	value ? `${Math.round(Number(value) * 1024)}MiB` : undefined;

/** Drops the options left empty, so Incus applies its own defaults. */
export const compact = (config: Record<string, string | undefined>) =>
	Object.fromEntries(
		Object.entries(config).filter((entry): entry is [string, string] =>
			Boolean(entry[1]),
		),
	);

export interface Profile {
	name: string;
	devices: Record<string, Record<string, string>> | null;
}

export interface Pool {
	name: string;
	driver: string;
}

export interface Network {
	name: string;
	type: string;
	managed: boolean;
}

export const usePools = () =>
	useList<Pool>(path(["storage-pools"], { recursion: "1" }));

export const useNetworks = (project: string) =>
	useList<Network>(path(["networks"], { recursion: "1", project }));

/** Closes the panel and shows what was just made. */
export function useLead() {
	const navigate = useNavigate();
	const showProject = useShowProject();
	return (
		project: string | undefined,
		page: string,
		search: Record<string, string> = {},
	) => {
		announceCreated();
		if (project) showProject(project);
		closeCreate();
		void navigate({
			to: "/$",
			params: { _splat: page },
			search: search as never,
		});
	};
}
