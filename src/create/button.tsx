// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Tooltip, TooltipContent, TooltipTrigger } from "@hyecompany/vem-ui";
import { useLocation } from "@tanstack/react-router";
import { Glyph } from "@/layout/controls";
import { useShortcut } from "@/layout/shortcut";
import { type CreateRequest, openCreate } from "./store.ts";

/** What each page lists, so its button leads to the right form. */
const pages: [path: string, request: CreateRequest][] = [
	["/instances/containers", { kind: "instance", type: "container" }],
	[
		"/instances/virtual-machines",
		{ kind: "instance", type: "virtual-machine" },
	],
	["/images", { kind: "image" }],
	["/profiles", { kind: "profile" }],
	["/networks", { kind: "network" }],
	["/storage-pools", { kind: "pool" }],
	["/storage/volumes", { kind: "volume" }],
	["/storage/buckets", { kind: "bucket" }],
	["/storage/isos", { kind: "iso" }],
	["/projects", { kind: "project" }],
];

/** The one way in, beside the logo: goes to the creation page. */
export function NewButton({ onPick }: { onPick(): void }) {
	const { pathname } = useLocation();
	const here = pages.find(([path]) => pathname.startsWith(path))?.[1];
	const onNew = () => {
		onPick();
		openCreate(here ?? { kind: "instance" });
	};
	useShortcut("n", () => {
		if (!pathname.startsWith("/new")) onNew();
	});
	return (
		<Tooltip>
			<TooltipTrigger
				type="button"
				aria-label="New"
				onClick={onNew}
				className="primary size-9! px-0! group-data-[collapsible=icon]:size-8! pointer-coarse:size-11!"
			>
				<Glyph name="add" className="text-xl!" />
			</TooltipTrigger>
			<TooltipContent side="right">
				New
				<kbd className="font-sans opacity-60">N</kbd>
			</TooltipContent>
		</Tooltip>
	);
}
