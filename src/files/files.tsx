// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	type ReactNode,
	useContext,
	useEffect,
	useState,
	useSyncExternalStore,
} from "react";
import { useT } from "@/i18n";
import { ListTab } from "@/instance/table";
import { Dialog, Failure, Field, Lines } from "@/instance/ui";
import { RefreshSignal } from "@/instance/use-load";
import { Hint } from "@/layout/controls";
import { type Column, SearchField } from "@/layout/data-table";
import {
	DownloadIcon,
	FileIcon,
	FolderIcon,
	NewFolderIcon,
	SearchIcon,
	SymlinkIcon,
} from "@/layout/icons";
import { PathTrail } from "@/layout/path-trail";
import { useReadOnly } from "@/layout/read-only";
import { useRemoval } from "@/layout/removal";
import { notifyFailure } from "@/layout/toast";
import { UploadArea } from "@/layout/upload-area";
import { formatBytes } from "@/monitoring/format";
import { Empty } from "@/monitoring/panels";
import { FileView } from "./file-view.tsx";
import { type Entry, type Folders, foldersOf, ownerOf } from "./folders.ts";
import { permissionBits, permissionWords } from "./permissions.ts";
import {
	createFolder,
	type FileSource,
	folderOf,
	follow,
	join,
	type Place,
	remove,
	write,
} from "./source.ts";
import { FileTree } from "./tree.tsx";

interface Props {
	source: FileSource;
	/** What the address of the page opens. */
	place: Place;
	onOpen(place: Place, replace?: boolean): void;
	/** What to offer when nothing can be read because the instance is stopped. */
	stopped?: ReactNode;
}

/** The files of an instance or a volume: a folder as a list, a file beside its tree. */
export function Files(props: Props) {
	const { source, place, onOpen } = props;
	const folders = foldersOf(source);
	const { all, owners } = useSyncExternalStore(
		folders.subscribe,
		() => folders.state,
	);
	useEffect(() => () => folders.pause(), [folders]);
	const { file } = place;
	if (file === undefined)
		return (
			<FolderList {...props} folders={folders} all={all} owners={owners} />
		);
	return (
		<div className="file-page">
			<FileTree
				source={source}
				folders={folders}
				all={all}
				file={file}
				onOpen={(next) => onOpen({ file: next })}
			/>
			<FileView
				key={file}
				{...props}
				file={file}
				folder={all.get(folderOf(file))}
				owners={owners}
				onWritten={() => void folders.read(folderOf(file))}
			/>
		</div>
	);
}

function nameFrom(form: FormData, t: ReturnType<typeof useT>, taken: string[]) {
	const name = String(form.get("name")).trim();
	if (!name) throw new Error(t("Give the file a name."));
	if (name.includes("/"))
		throw new Error(t("A file name cannot contain a slash."));
	if (taken.includes(name))
		throw new Error(
			t('"{next}" already exists in this folder.', { next: name }),
		);
	return name;
}

function FolderList({
	source,
	place,
	onOpen,
	stopped,
	folders,
	all,
	owners,
}: Props & {
	folders: Folders;
	all: Folders["state"]["all"];
	owners: Folders["state"]["owners"];
}) {
	const t = useT();
	const readOnly = useReadOnly();
	const path = place.path || "/";
	const folder = all.get(path);
	const turn = useContext(RefreshSignal);
	const [search, setSearch] = useState("");
	const [creating, setCreating] = useState<"file" | "folder">();
	// biome-ignore lint/correctness/useExhaustiveDependencies: the refresh button asks for another read.
	useEffect(() => void folders.read(path), [folders, path, turn]);
	const refresh = () => void folders.read(path);
	const moved = folder?.moved;
	useEffect(() => {
		if (moved) onOpen(moved, true);
	}, [moved, onOpen]);

	const entries = folder?.entries;
	const names = entries?.map(({ name }) => name);
	const term = search.trim().toLowerCase();
	const visible = entries?.filter((entry) =>
		entry.name.toLowerCase().includes(term),
	);
	const removal = useRemoval<Entry>({
		rows: visible,
		// The same name in another folder is another file.
		rowKey: ({ name }) => join(path, name),
		rowLabel: ({ name }) => name,
		remove: ({ name, type }) =>
			remove(source, join(path, name), type === "directory"),
		note: (chosen) =>
			chosen.some(({ type }) => type === "directory") ? (
				<p className="text-muted-foreground">
					{t("Everything inside is deleted too.")}
				</p>
			) : undefined,
		onDone: refresh,
	});
	const open = async ({ name, type }: Entry) => {
		const target = join(path, name);
		if (type === "file") return onOpen({ file: target });
		if (type === "directory") return onOpen({ path: target });
		try {
			const end = await follow(source, target);
			onOpen(end.type === "directory" ? { path: end.path } : { file: target });
		} catch (cause) {
			notifyFailure(t("Could not open {name}", { name }), cause);
		}
	};
	const columns: Column<Entry>[] = [
		{
			key: "name",
			label: "Name",
			value: ({ type, name }) => `${type === "directory" ? 0 : 1}${name}`,
			cell: (entry) => {
				const Icon =
					entry.type === "directory"
						? FolderIcon
						: entry.type === "symlink"
							? SymlinkIcon
							: FileIcon;
				return (
					<button
						type="button"
						className="item-link gap-3! text-left"
						onClick={() => void open(entry)}
					>
						<Icon
							className={`size-4! ${entry.type === "directory" ? "text-primary" : "text-muted-foreground"}`}
						/>
						<span className="break-all">{entry.name}</span>
					</button>
				);
			},
		},
		{
			key: "size",
			label: "Size",
			card: "line",
			value: ({ size }) => size,
			cell: ({ size }) => (size === undefined ? null : formatBytes(size)),
		},
		{
			key: "mode",
			label: "Mode",
			priority: 2,
			card: "line",
			value: ({ mode }) => mode,
			cell: ({ mode }) => {
				const bits = permissionBits(mode);
				if (!bits) return null;
				return (
					<Hint text={permissionWords(mode)}>
						<span className="inline-block cursor-default font-mono text-[13px]">
							{bits.symbolic}
						</span>
					</Hint>
				);
			},
		},
		{
			key: "owner",
			label: "Owner",
			priority: 2,
			value: (entry) => ownerOf(owners, entry),
			cell: (entry) => ownerOf(owners, entry) ?? null,
		},
	];
	const dropArea = !readOnly && (
		<UploadArea
			names={names}
			send={(file, transfer) =>
				write(source, join(path, file.name), file, undefined, transfer)
			}
			onDone={refresh}
		/>
	);
	const empty = term ? (
		<Empty icon={SearchIcon}>{t("Nothing matches")}</Empty>
	) : (
		<Empty icon={FolderIcon} action={dropArea}>
			{t("This folder is empty")}
		</Empty>
	);

	return (
		<div className="space-y-4">
			<div className="list-toolbar flex flex-wrap items-center justify-between gap-3">
				{removal.bar}
				<PathTrail
					path={path}
					onOpen={(target) =>
						target === path ? refresh() : onOpen({ path: target })
					}
				/>
				<div className="flex flex-wrap items-center gap-2">
					{names && !readOnly && (
						<div className="gives-way contents">
							<button
								type="button"
								className="control"
								onClick={() => setCreating("folder")}
							>
								<NewFolderIcon className="size-4 text-muted-foreground" />
								{t("Folder")}
							</button>
							<button
								type="button"
								className="control"
								onClick={() => setCreating("file")}
							>
								<FileIcon className="size-4 text-muted-foreground" />
								{t("File")}
							</button>
						</div>
					)}
					<SearchField
						label={t("Search files")}
						value={search}
						onChange={setSearch}
					/>
				</div>
			</div>
			{!!names?.length && dropArea}
			{folder?.error &&
				(stopped ? (
					<Empty icon={FolderIcon} action={stopped}>
						{folder.error}
					</Empty>
				) : (
					<Failure>{folder.error}</Failure>
				))}
			{!entries && !folder?.error && <Lines />}
			{entries?.length === 0 && empty}
			{!!entries?.length && (
				<ListTab
					label={t("Files")}
					rows={visible}
					columns={columns}
					rowKey={(entry) => join(path, entry.name)}
					rowLabel={(entry) => entry.name}
					removal={removal}
					empty={empty}
					actions={(entry) => (
						<div className="flex justify-end">
							{entry.type === "file" && (
								<Hint text={t("Download")}>
									<a
										className="icon-button pointer-coarse:size-11"
										aria-label={t("Download {name}", { name: entry.name })}
										href={source.url(join(path, entry.name))}
										download={entry.name}
									>
										<DownloadIcon className="size-4" />
									</a>
								</Hint>
							)}
						</div>
					)}
				/>
			)}
			{creating && (
				<Dialog
					title={creating === "folder" ? t("New folder") : t("New file")}
					submit={t("Create")}
					onClose={() => setCreating(undefined)}
					onSubmit={async (form) => {
						const target = join(path, nameFrom(form, t, names ?? []));
						if (creating === "folder") {
							await createFolder(source, target);
							refresh();
							return;
						}
						await write(source, target, "");
						refresh();
						onOpen({ file: target });
					}}
				>
					<Field label={t("Name")}>
						<input
							name="name"
							required
							spellCheck={false}
							autoComplete="off"
							className="input"
						/>
					</Field>
				</Dialog>
			)}
			{removal.dialog}
		</div>
	);
}
