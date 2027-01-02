// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n";
import { Glyph } from "@/layout/controls";
import {
	FileIcon,
	FolderIcon,
	FolderOpenIcon,
	SymlinkIcon,
} from "@/layout/icons";
import type { Entry, Folder, Folders } from "./folders.ts";
import { type FileSource, folderOf, follow, join } from "./source.ts";

interface Line {
	path: string;
	level: number;
	/** Nothing while a folder is read, or when it could not be. */
	entry?: Entry;
	error?: string;
}

const parents = (path: string): string[] =>
	path === "/" ? ["/"] : [...parents(folderOf(path)), path];

/** The lines of the open folders, in the order they are drawn. */
function lines(
	all: ReadonlyMap<string, Folder>,
	open: ReadonlySet<string>,
	folder = "/",
	level = 1,
): Line[] {
	const read = all.get(folder);
	// Folders come first, so nothing is placed before all types are known.
	if (!read?.ready) return [{ path: folder, level }];
	if (read.error) return [{ path: folder, level, error: read.error }];
	return (read.entries ?? []).flatMap((entry) => {
		const path = join(folder, entry.name);
		return [
			{ path, level, entry },
			...(entry.type === "directory" && open.has(path)
				? lines(all, open, path, level + 1)
				: []),
		];
	});
}

/** The folders around an open file, read one by one as they are opened. */
export function FileTree({
	source,
	folders,
	all,
	file,
	onOpen,
}: {
	source: FileSource;
	folders: Folders;
	all: ReadonlyMap<string, Folder>;
	file: string;
	onOpen(file: string): void;
}) {
	const t = useT();
	const [open, setOpen] = useState<ReadonlySet<string>>(
		() => new Set(parents(folderOf(file))),
	);
	const [shown, setShown] = useState(file);
	const [focused, setFocused] = useState<string>();
	const tree = useRef<HTMLDivElement>(null);
	const typed = useRef({ text: "", at: 0 });
	// A file opened from elsewhere shows where it is.
	if (shown !== file) {
		setShown(file);
		setFocused(undefined);
		setOpen(new Set([...open, ...parents(folderOf(file))]));
	}
	const asked = [...open].join("\n");
	useEffect(() => {
		for (const path of asked.split("\n"))
			if (!folders.state.all.has(path)) void folders.read(path);
	}, [asked, folders]);

	const rows = lines(all, open);
	const items = rows.filter((line) => line.entry);
	const active =
		items.find(({ path }) => path === focused) ??
		items.find(({ path }) => path === file) ??
		items[0];
	const ready = items.some(({ path }) => path === file);
	// biome-ignore lint/correctness/useExhaustiveDependencies: another file, or its folder once read, moves the view.
	useEffect(() => {
		tree.current
			?.querySelector('[aria-selected="true"]')
			?.scrollIntoView?.({ block: "nearest" });
	}, [file, ready]);

	const focus = (line: Line | undefined) => {
		if (!line) return;
		setFocused(line.path);
		tree.current
			?.querySelector<HTMLElement>(`[data-path="${CSS.escape(line.path)}"]`)
			?.focus();
	};
	const toggle = (path: string, next = !open.has(path)) => {
		const changed = new Set(open);
		if (next) changed.add(path);
		else changed.delete(path);
		setOpen(changed);
	};
	const press = async ({ path, entry }: Line) => {
		setFocused(path);
		if (entry?.type === "directory") return toggle(path);
		if (entry?.type === "symlink") {
			const end = await follow(source, path).catch(() => undefined);
			if (end?.type === "directory") {
				setOpen((current) => new Set([...current, ...parents(end.path)]));
				setFocused(end.path);
				return;
			}
		}
		onOpen(path);
	};
	const move = (event: KeyboardEvent, line: Line) => {
		const at = items.indexOf(line);
		const folder = line.entry?.type === "directory";
		const opened = folder && open.has(line.path);
		if (event.key === "ArrowDown") focus(items[at + 1]);
		else if (event.key === "ArrowUp") focus(items[at - 1]);
		else if (event.key === "Home") focus(items[0]);
		else if (event.key === "End") focus(items.at(-1));
		else if (event.key === "ArrowRight") {
			if (folder && !opened) toggle(line.path, true);
			else if (opened && (items[at + 1]?.level ?? 0) > line.level)
				focus(items[at + 1]);
		} else if (event.key === "ArrowLeft") {
			if (opened) toggle(line.path, false);
			else focus(items.find(({ path }) => path === folderOf(line.path)));
		} else if (
			event.key.length === 1 &&
			event.key !== " " &&
			!event.metaKey &&
			!event.ctrlKey &&
			!event.altKey
		) {
			// Letters typed in a row make the start of a name.
			const late = event.timeStamp - typed.current.at > 700;
			const text = (late ? "" : typed.current.text) + event.key.toLowerCase();
			typed.current = { text, at: event.timeStamp };
			const from = text.length > 1 ? at : at + 1;
			focus(
				[...items.slice(from), ...items.slice(0, from)].find(({ entry }) =>
					entry?.name.toLowerCase().startsWith(text),
				),
			);
		} else return;
		event.preventDefault();
		event.stopPropagation();
	};

	return (
		<div ref={tree} role="tree" aria-label={t("Files")} className="file-tree">
			{rows.map((line) => {
				const { path, level, entry, error } = line;
				const style = { "--level": level - 1 } as React.CSSProperties;
				if (!entry)
					return (
						<div
							key={`${path}?`}
							role="none"
							className="tree-row"
							style={style}
						>
							{error ? (
								<span className="truncate text-muted-foreground" title={error}>
									{error}
								</span>
							) : (
								<Skeleton className="h-3.5 w-24" />
							)}
						</div>
					);
				const folder = entry.type === "directory";
				const opened = folder && open.has(path);
				const Icon = opened
					? FolderOpenIcon
					: folder
						? FolderIcon
						: entry.type === "symlink"
							? SymlinkIcon
							: FileIcon;
				return (
					<button
						key={path}
						type="button"
						role="treeitem"
						aria-level={level}
						aria-expanded={folder ? opened : undefined}
						aria-selected={path === file}
						tabIndex={path === active?.path ? 0 : -1}
						data-path={path}
						title={entry.name}
						className="tree-row"
						style={style}
						onClick={() => void press(line)}
						onKeyDown={(event) => move(event, line)}
					>
						<span className="tree-chevron">
							{folder && <Glyph name="next" />}
						</span>
						<Icon
							className={`size-4 shrink-0 ${folder ? "text-primary" : "text-muted-foreground"}`}
						/>
						<span className="truncate">{entry.name}</span>
					</button>
				);
			})}
		</div>
	);
}
