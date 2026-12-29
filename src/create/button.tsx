// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Tooltip, TooltipContent, TooltipTrigger } from "@hyecompany/vem-ui";
import { type KeyboardEvent, useId, useRef } from "react";
import { AddIcon } from "@/layout/icons";
import { useShortcut } from "@/layout/shortcut";
import { kinds } from "./kinds.ts";
import {
	type CreateRequest,
	isCreating,
	openCreate,
	useOnCreated,
} from "./store.ts";

/** The sidebar button and its menu of everything that can be made. */
export function NewMenu({ onPick }: { onPick(): void }) {
	const id = useId();
	const button = useRef<HTMLButtonElement>(null);
	const menu = useRef<HTMLDivElement>(null);
	useShortcut("n", () => {
		if (!isCreating()) menu.current?.togglePopover();
	});
	const items = () => [
		...(menu.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ??
			[]),
	];
	const place = () => {
		const from = button.current?.getBoundingClientRect();
		const list = menu.current;
		if (!from || !list) return;
		const narrow = from.width < 80;
		const left = narrow ? from.right + 8 : from.left;
		const top = narrow ? from.top : from.bottom + 4;
		list.style.left = `${left}px`;
		list.style.top = `${Math.max(8, Math.min(top, window.innerHeight - list.offsetHeight - 8))}px`;
		list.style.width = `${Math.max(from.width, 208)}px`;
		items()[0]?.focus();
	};
	const move = (event: KeyboardEvent) => {
		if (event.key === "Tab") return menu.current?.hidePopover();
		const all = items();
		const at = all.indexOf(document.activeElement as HTMLButtonElement);
		const next = {
			ArrowDown: at + 1,
			ArrowUp: at - 1,
			Home: 0,
			End: all.length - 1,
		}[event.key];
		if (next === undefined) return;
		event.preventDefault();
		all[(next + all.length) % all.length]?.focus();
	};
	return (
		<>
			<Tooltip>
				<TooltipTrigger
					ref={button}
					type="button"
					popoverTarget={id}
					aria-haspopup="menu"
					className="primary w-full group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:px-0 pointer-coarse:h-11"
				>
					<AddIcon className="size-[18px]" />
					<span className="group-data-[collapsible=icon]:sr-only">New</span>
				</TooltipTrigger>
				<TooltipContent side="right">
					New
					<kbd className="font-sans opacity-60">N</kbd>
				</TooltipContent>
			</Tooltip>
			<div
				ref={menu}
				id={id}
				popover="auto"
				role="menu"
				tabIndex={-1}
				aria-label="New"
				onToggle={(event) => event.newState === "open" && place()}
				onKeyDown={move}
				className="fixed inset-auto m-0 max-h-[calc(100svh-1rem)] overflow-y-auto rounded-xl border bg-popover p-1 text-sm text-popover-foreground shadow-lg"
			>
				{kinds.map(({ kind, label, icon: Icon }) => (
					<button
						key={kind}
						type="button"
						role="menuitem"
						onClick={() => {
							menu.current?.hidePopover();
							onPick();
							openCreate({ kind });
						}}
						className="row flex h-9 w-full items-center gap-3 px-2.5 focus-visible:bg-(--hover) pointer-coarse:h-11"
					>
						<Icon className="size-[18px] text-muted-foreground" />
						{label}
					</button>
				))}
			</div>
		</>
	);
}

const pages: Record<string, CreateRequest> = {
	instance: { kind: "instance" },
	container: { kind: "instance", type: "container" },
	"virtual-machine": { kind: "instance", type: "virtual-machine" },
	Images: { kind: "image" },
	Profiles: { kind: "profile" },
	Networks: { kind: "network" },
	"Storage Pools": { kind: "pool" },
	Volumes: { kind: "volume" },
	Buckets: { kind: "bucket" },
	ISOs: { kind: "iso" },
};

/** The header button of a list page, which also reloads it after a creation. */
export function CreateButton({
	page,
	onCreated,
}: {
	page: string;
	onCreated?(): void;
}) {
	useOnCreated(onCreated);
	const request = pages[page];
	if (!request) return null;
	const noun =
		request.type === "container"
			? "container"
			: request.type === "virtual-machine"
				? "virtual machine"
				: kinds.find(({ kind }) => kind === request.kind)?.noun;
	return (
		<button
			type="button"
			onClick={() => openCreate(request)}
			className="primary ml-1 max-sm:w-8 max-sm:px-0 pointer-coarse:h-11 pointer-coarse:max-sm:w-11"
		>
			<AddIcon className="size-4" />
			<span className="max-sm:sr-only">New {noun}</span>
		</button>
	);
}
