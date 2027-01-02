// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useLocation } from "@tanstack/react-router";
import { useCan } from "@/auth/rights";
import { useShortcut } from "@/layout/shortcut";
import { kinds } from "./kinds.ts";
import { type CreateRequest, createAction, openCreate } from "./store.ts";

/** What each page lists, so its button leads to the right form. */
const pages: [path: string, request: CreateRequest][] = [
	["/instances/containers", { kind: "instance", type: "container" }],
	[
		"/instances/virtual-machines",
		{ kind: "instance", type: "virtual-machine" },
	],
	["/images", { kind: "image" }],
	["/profiles", { kind: "profile" }],
	["/networks/acls", { kind: "acl" }],
	["/networks/address-sets", { kind: "address-set" }],
	["/networks/zones", { kind: "zone" }],
	["/networks/integrations", { kind: "integration" }],
	["/networks", { kind: "network" }],
	["/storage-pools", { kind: "pool" }],
	["/storage/volumes", { kind: "volume" }],
	["/storage/buckets", { kind: "bucket" }],
	["/storage/isos", { kind: "iso" }],
	["/storage", { kind: "volume" }],
	["/projects", { kind: "project" }],
];

/**
 * Opens the creation page for the page being looked at, or for an instance.
 * Nothing is returned to someone who may create nothing.
 */
export function useNewCreate(onOpen?: () => void) {
	const can = useCan();
	const { pathname } = useLocation();
	const here = pages.find(([path]) => pathname.startsWith(path))?.[1];
	const request = [
		...(here ? [here] : []),
		...kinds.map(({ kind }): CreateRequest => ({ kind })),
	].find(({ kind }) => can(createAction(kind)));
	const open = () => {
		if (!request) return;
		onOpen?.();
		openCreate(request);
	};
	useShortcut("n", open);
	return request && open;
}
