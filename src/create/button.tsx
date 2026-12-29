// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Tooltip, TooltipContent, TooltipTrigger } from "@hyecompany/vem-ui";
import { useLocation } from "@tanstack/react-router";
import { useState } from "react";
import { ActionMenu, Glyph } from "@/layout/controls";
import { useShortcut } from "@/layout/shortcut";
import { kinds } from "./kinds.ts";
import { type CreateRequest, isCreating, openCreate } from "./store.ts";

/** What each page lists, offered first when the menu opens there. */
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

/** The only way in to create something, always in the same place. */
export function NewMenu({
	side,
	onPick,
}: {
	side: "right" | "bottom";
	onPick(): void;
}) {
	const [open, setOpen] = useState(false);
	const { pathname } = useLocation();
	const here = pages.find(([path]) => pathname.startsWith(path))?.[1];
	const ordered = here
		? [...kinds].sort(
				(a, b) => Number(b.kind === here.kind) - Number(a.kind === here.kind),
			)
		: kinds;
	useShortcut("n", () => {
		if (!isCreating()) setOpen(true);
	});
	return (
		<Tooltip disabled={open}>
			<ActionMenu
				label="New"
				side={side}
				align={side === "right" ? "start" : "center"}
				open={open}
				onOpenChange={setOpen}
				entries={ordered.map(({ kind, label, icon }, index) => ({
					label,
					icon,
					separated: !!here && index === 1,
					onSelect: () => {
						onPick();
						openCreate(kind === here?.kind ? here : { kind });
					},
				}))}
				trigger={
					<TooltipTrigger
						type="button"
						className="primary size-9! px-0! group-data-[collapsible=icon]:size-8! pointer-coarse:size-11!"
					>
						<Glyph
							name="add"
							className="text-xl! transition-transform duration-150 in-data-popup-open:rotate-45"
						/>
					</TooltipTrigger>
				}
			/>
			<TooltipContent side="right">
				New
				<kbd className="font-sans opacity-60">N</kbd>
			</TooltipContent>
		</Tooltip>
	);
}
