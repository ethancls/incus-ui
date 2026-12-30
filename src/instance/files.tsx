// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useNavigate, useSearch } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { translate, useT } from "@/i18n";
import { ConfirmDialog, Drawer, DrawerCancel, Hint } from "@/layout/controls";
import { type Column, SearchField } from "@/layout/data-table";
import {
	DeleteIcon,
	DownloadIcon,
	FileIcon,
	FolderIcon,
	NewFolderIcon,
	RenameIcon,
	SearchIcon,
	SymlinkIcon,
	UploadIcon,
} from "@/layout/icons";
import { BusyLabel, Spinner } from "@/layout/spinner";
import { UnsavedGuard } from "@/layout/unsaved";
import { formatBytes } from "@/monitoring/format";
import { Empty } from "@/monitoring/panels";
import { instancePath, message } from "./api.ts";
import { readText } from "./console.tsx";
import { useInstance } from "./context.ts";
import { ListTab } from "./table.tsx";
import {
	Dialog,
	Failure,
	Field,
	IconAction,
	Lines,
	StartButton,
} from "./ui.tsx";
import { useLoad } from "./use-load.ts";

interface Entry {
	name: string;
	type?: string;
	mode?: string;
	owner?: string;
	size?: number;
}

type Node =
	| { type: "directory"; names: string[] }
	| { type: "file" | "symlink"; size: number };

type Identities = {
	users: Map<number, string>;
	groups: Map<number, string>;
};

const EDIT_LIMIT = 1024 * 1024;
const identitiesCache = new Map<string, Promise<Identities>>();

const join = (folder: string, name: string) =>
	`${folder.replace(/\/$/, "")}/${name}`;

const fileUrl = (instance: { project: string; name: string }, target: string) =>
	instancePath(instance, `/files?path=${encodeURIComponent(target)}`);

/** Resolves a link target, absolute or relative, against its folder. */
function resolve(folder: string, target: string) {
	const parts: string[] = [];
	const full = target.startsWith("/") ? target : join(folder, target);
	for (const part of full.split("/"))
		if (part === "..") parts.pop();
		else if (part && part !== ".") parts.push(part);
	return `/${parts.join("/")}`;
}

async function check(response: Response) {
	if (response.ok) return response;
	const body = await response.json().catch(() => undefined);
	throw new Error(
		body?.error ||
			translate("Incus answered {status}.", { status: response.status }),
	);
}

const parseUsers = (text: string) =>
	new Map(
		text
			.split("\n")
			.map((line) => line.split(":"))
			.filter((parts) => parts.length >= 3)
			.map(([name, , id]) => [Number(id), name] as const)
			.filter(([id, name]) => Number.isFinite(id) && !!name),
	);

async function loadIdentities(instance: {
	project: string;
	name: string;
}): Promise<Identities> {
	const [passwd, group] = await Promise.all([
		readText(fileUrl(instance, "/etc/passwd"), new AbortController().signal),
		readText(fileUrl(instance, "/etc/group"), new AbortController().signal),
	]);
	return { users: parseUsers(passwd), groups: parseUsers(group) };
}

/** Names come from the instance itself; a VM without agent keeps its numbers. */
function identities(instance: { project: string; name: string }) {
	const key = `${instance.project}/${instance.name}`;
	let pending = identitiesCache.get(key);
	if (!pending) {
		pending = loadIdentities(instance).catch((cause) => {
			identitiesCache.delete(key);
			throw cause;
		});
		identitiesCache.set(key, pending);
	}
	return pending;
}

function ownerLabel(ids: Identities | undefined, uid?: number, gid?: number) {
	if (uid === undefined || gid === undefined) return undefined;
	const user = ids?.users.get(uid) ?? String(uid);
	const group = ids?.groups.get(gid) ?? String(gid);
	return user === group ? user : `${user}:${group}`;
}

const triad = (
	bits: number,
	special: number,
	setChar: string,
	clearChar: string,
) => {
	const read = bits & 4 ? "r" : "-";
	const write = bits & 2 ? "w" : "-";
	const execute = special
		? bits & 1
			? setChar
			: clearChar
		: bits & 1
			? "x"
			: "-";
	return `${read}${write}${execute}`;
};

function permissionBits(mode?: string) {
	if (!mode || !/^[0-7]+$/.test(mode.trim())) return undefined;
	const bits = Number.parseInt(mode.trim(), 8) & 0o7777;
	const owner = (bits >> 6) & 7;
	const group = (bits >> 3) & 7;
	const other = bits & 7;
	return {
		owner,
		group,
		other,
		symbolic: [
			triad(owner, bits & 0o4000, "s", "S"),
			triad(group, bits & 0o2000, "s", "S"),
			triad(other, bits & 0o1000, "t", "T"),
		].join(" "),
	};
}

const words = (bits: number) =>
	[bits & 4 && "read", bits & 2 && "write", bits & 1 && "execute"]
		.filter(Boolean)
		.join(", ") || "no access";

function permissionWords(mode?: string) {
	const parsed = permissionBits(mode);
	if (!parsed) return undefined;
	return translate("Owner: {owner}. Group: {group}. Others: {other}.", {
		owner: words(parsed.owner),
		group: words(parsed.group),
		other: words(parsed.other),
	});
}

function decodeText(buffer: ArrayBuffer): string | undefined {
	const bytes = new Uint8Array(buffer);
	if (bytes.subarray(0, 8192).includes(0)) return undefined;
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		return undefined;
	}
}

async function writeFile(
	instance: { project: string; name: string },
	target: string,
	content: string,
) {
	await check(
		await fetch(fileUrl(instance, target), {
			method: "POST",
			headers: {
				"Content-Type": "application/octet-stream",
				"X-Incus-type": "file",
				"X-Incus-write": "overwrite",
			},
			body: content,
		}),
	);
}

type Loaded =
	| { kind: "text"; text: string }
	| { kind: "refused"; reason: string };

function EditorForm({
	instance,
	folder,
	file,
	text,
	names,
	onClose,
	onDone,
}: {
	instance: { project: string; name: string };
	folder: string;
	file?: { path: string; name: string };
	text: string;
	names: string[];
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	const [name, setName] = useState(file?.name ?? "");
	const [value, setValue] = useState(text);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const dirty = file ? value !== text : name !== "" || value !== "";
	const persist = async () => {
		if (file) {
			await writeFile(instance, file.path, value);
			return;
		}
		const next = name.trim();
		if (!next) throw new Error(t("Give the file a name."));
		if (next.includes("/"))
			throw new Error(t("A file name cannot contain a slash."));
		if (names.includes(next))
			throw new Error(
				t('"{next}" already exists in this folder.', { next: next }),
			);
		await writeFile(instance, join(folder, next), value);
	};
	const save = async () => {
		setBusy(true);
		setError(undefined);
		try {
			await persist();
			onDone();
			onClose();
		} catch (cause) {
			setError(message(cause));
			setBusy(false);
		}
	};
	const saveForGuard = async () => {
		try {
			await persist();
			onDone();
			return true;
		} catch (cause) {
			setError(message(cause));
			throw cause;
		}
	};
	return (
		<Drawer
			title={file ? file.name : "New file"}
			open
			onClose={onClose}
			dirty={dirty}
			onSave={saveForGuard}
		>
			<UnsavedGuard dirty={dirty} onSave={saveForGuard} />
			<div className="flex h-full min-h-0 flex-col gap-3 text-sm">
				{file ? (
					<p className="text-[13px] break-all text-muted-foreground">
						{folder}
					</p>
				) : (
					<Field label={t("Name")}>
						<input
							className="input"
							value={name}
							spellCheck={false}
							onChange={(event) => setName(event.target.value)}
						/>
					</Field>
				)}
				<textarea
					aria-label={t("Content")}
					className="input editor font-mono"
					spellCheck={false}
					value={value}
					onChange={(event) => setValue(event.target.value)}
				/>
				{error && (
					<p role="alert" className="break-words text-destructive">
						{error}
					</p>
				)}
				{dirty && (
					<div className="sticky bottom-0 mt-auto flex shrink-0 justify-end gap-2 bg-popover pt-2">
						<DrawerCancel />
						<button
							type="button"
							className="control primary disabled:opacity-40"
							disabled={busy || (!file && !name.trim())}
							aria-busy={busy}
							onClick={() => void save()}
						>
							<BusyLabel busy={busy}>{t("Save")}</BusyLabel>
						</button>
					</div>
				)}
			</div>
		</Drawer>
	);
}

function ExistingFileEditor({
	instance,
	folder,
	file,
	names,
	onClose,
	onDone,
}: {
	instance: { project: string; name: string };
	folder: string;
	file: { path: string; name: string };
	names: string[];
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	const loaded = useLoad(
		`${instance.project}/${instance.name}:${file.path}`,
		async (signal): Promise<Loaded> => {
			const response = await fetch(fileUrl(instance, file.path), {
				credentials: "include",
				cache: "no-store",
				signal,
			});
			if (!response.ok) {
				const body = await response.json().catch(() => undefined);
				throw new Error(
					body?.error ||
						t("Incus answered {status}.", { status: response.status }),
				);
			}
			const length = Number(response.headers.get("content-length"));
			if (Number.isFinite(length) && length > EDIT_LIMIT)
				return {
					kind: "refused",
					reason: t(
						"This file is {length}. Files larger than {EDIT_LIMIT} cannot be edited here.",
						{
							length: formatBytes(length),
							EDIT_LIMIT: formatBytes(EDIT_LIMIT),
						},
					),
				};
			const text = decodeText(await response.arrayBuffer());
			if (text === undefined)
				return {
					kind: "refused",
					reason: t("This file is binary and cannot be edited here."),
				};
			return { kind: "text", text };
		},
	);
	const download = (
		<a
			className="control"
			href={fileUrl(instance, file.path)}
			download={file.name}
		>
			<DownloadIcon className="size-4 text-primary" />
			{t("Download")}
		</a>
	);
	if (loaded.error)
		return (
			<Drawer title={file.name} open onClose={onClose}>
				<Failure>{loaded.error}</Failure>
			</Drawer>
		);
	if (!loaded.data)
		return (
			<Drawer title={file.name} open onClose={onClose}>
				<Lines />
			</Drawer>
		);
	if (loaded.data.kind === "refused")
		return (
			<Drawer title={file.name} open onClose={onClose}>
				<Empty icon={FileIcon} action={download}>
					{loaded.data.reason}
				</Empty>
			</Drawer>
		);
	return (
		<EditorForm
			instance={instance}
			folder={folder}
			file={file}
			text={loaded.data.text}
			names={names}
			onClose={onClose}
			onDone={onDone}
		/>
	);
}

function FileEditor(props: {
	instance: { project: string; name: string };
	folder: string;
	file?: { path: string; name: string };
	names: string[];
	onClose(): void;
	onDone(): void;
}) {
	if (!props.file)
		return (
			<EditorForm
				instance={props.instance}
				folder={props.folder}
				text=""
				names={props.names}
				onClose={props.onClose}
				onDone={props.onDone}
			/>
		);
	return (
		<ExistingFileEditor
			instance={props.instance}
			folder={props.folder}
			file={props.file}
			names={props.names}
			onClose={props.onClose}
			onDone={props.onDone}
		/>
	);
}

export function InstanceFiles() {
	const t = useT();
	const { instance } = useInstance();
	const navigate = useNavigate();
	const searchParams: { path?: string } = useSearch({ strict: false });
	const [search, setSearch] = useState("");
	const path = searchParams.path || "/";
	const url = (target: string) => fileUrl(instance, target);
	const open = (target: string) =>
		void navigate({ to: ".", search: { path: target } as never });

	const node = useLoad<Node>(url(path), async (signal) => {
		const head = await check(
			await fetch(url(path), { method: "HEAD", signal, cache: "no-store" }),
		).catch(async (cause) => {
			// A HEAD answer has no body, so the reason comes from a GET.
			await readText(url(path), signal);
			throw cause;
		});
		const type = head.headers.get("x-incus-type");
		if (type !== "directory")
			return {
				type: type === "symlink" ? "symlink" : "file",
				size: Number(head.headers.get("content-length")),
			};
		const body = JSON.parse(await readText(url(path), signal));
		return { type, names: (body.metadata ?? []) as string[] };
	});

	const names = node.data?.type === "directory" ? node.data.names : undefined;
	const [details, setDetails] = useState<Record<string, Entry>>({});
	// biome-ignore lint/correctness/useExhaustiveDependencies: The instance changes on every poll; its identity does not.
	useEffect(() => {
		setDetails({});
		if (!names) return;
		const abort = new AbortController();
		const queue = [...names];
		let ids: Identities | undefined;
		const ready = identities(instance).then(
			(value) => {
				ids = value;
			},
			() => {
				// Numbers stay readable when passwd and group cannot be read.
			},
		);
		const worker = async () => {
			for (;;) {
				const name = queue.shift();
				if (name === undefined || abort.signal.aborted) return;
				try {
					const { headers } = await check(
						await fetch(url(join(path, name)), {
							method: "HEAD",
							signal: abort.signal,
							cache: "no-store",
						}),
					);
					const type = headers.get("x-incus-type") ?? undefined;
					const uidHeader = headers.get("x-incus-uid");
					const gidHeader = headers.get("x-incus-gid");
					const uid =
						uidHeader !== null && uidHeader !== ""
							? Number(uidHeader)
							: undefined;
					const gid =
						gidHeader !== null && gidHeader !== ""
							? Number(gidHeader)
							: undefined;
					const length = headers.get("content-length");
					const size =
						type === "file" &&
						length !== null &&
						Number.isFinite(Number(length))
							? Number(length)
							: undefined;
					const entry: Entry = {
						name,
						type,
						mode: headers.get("x-incus-mode") ?? undefined,
						size,
						...(ids ? { owner: ownerLabel(ids, uid, gid) } : {}),
					};
					setDetails((current) => ({ ...current, [name]: entry }));
				} catch {
					// The row stays with its name only.
				}
			}
		};
		void ready.then(() => {
			for (let index = 0; index < 12; index++) void worker();
		});
		return () => abort.abort();
	}, [names, path, instance.name, instance.project]);

	const [creating, setCreating] = useState(false);
	const [editing, setEditing] = useState<
		{ path: string; name: string } | "new" | undefined
	>();
	const [removing, setRemoving] = useState<Entry>();
	const [replacing, setReplacing] = useState<File[]>();
	const [uploading, setUploading] = useState<string>();
	const [failure, setFailure] = useState<string>();
	const input = useRef<HTMLInputElement>(null);
	const [over, setOver] = useState(false);

	const upload = async (files: File[]) => {
		setFailure(undefined);
		try {
			for (const file of files) {
				setUploading(file.name);
				await check(
					await fetch(url(join(path, file.name)), {
						method: "POST",
						headers: {
							"Content-Type": "application/octet-stream",
							"X-Incus-type": "file",
							"X-Incus-write": "overwrite",
						},
						body: file,
					}),
				);
			}
		} catch (cause) {
			setFailure(message(cause));
		}
		setUploading(undefined);
		node.refresh();
	};

	const receive = (files: File[]) => {
		if (files.some((file) => names?.includes(file.name))) setReplacing(files);
		else if (files.length) void upload(files);
	};

	const entries = names?.map((name) => details[name] ?? { name });
	const term = search.trim().toLowerCase();
	const visible = entries?.filter((entry) =>
		entry.name.toLowerCase().includes(term),
	);
	const follow = async (entry: Entry) => {
		const target = join(path, entry.name);
		if (!entry.type || entry.type === "directory") return open(target);
		if (entry.type === "symlink") {
			try {
				const resolved = resolve(
					path,
					(await readText(url(target), new AbortController().signal)).trim(),
				);
				const head = await fetch(url(resolved), {
					method: "HEAD",
					cache: "no-store",
				});
				if (head.headers.get("x-incus-type") === "directory")
					return open(resolved);
				setEditing({ path: resolved, name: entry.name });
			} catch (cause) {
				setFailure(message(cause));
			}
			return;
		}
		setEditing({ path: target, name: entry.name });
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
						onClick={() => void follow(entry)}
					>
						<Icon
							className={`size-4! translate-x-0! opacity-100! ${entry.type === "directory" ? "text-primary" : "text-muted-foreground"}`}
						/>
						{entry.name}
					</button>
				);
			},
		},
		{
			key: "size",
			label: "Size",
			value: ({ size }) => size,
			cell: ({ size, type }) =>
				size === undefined || type === "directory" ? null : formatBytes(size),
		},
		{
			key: "mode",
			label: "Mode",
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
			value: ({ owner }) => owner,
			cell: ({ owner }) => owner ?? null,
		},
	];
	const parts = path.split("/").filter(Boolean);
	const pathColor = (depth: number) => {
		const percent = Math.round(100 - (depth / Math.max(1, parts.length)) * 60);
		return `color-mix(in srgb, var(--primary) ${percent}%, var(--background))`;
	};
	const download = (target: string, name: string) => (
		<Hint text={t("Download")}>
			<a
				className="icon-button pointer-coarse:size-11"
				aria-label={t("Download {name}", { name: name })}
				href={url(target)}
				download={name}
			>
				<DownloadIcon className="size-4" />
			</a>
		</Hint>
	);

	const dropArea = (
		<button
			type="button"
			className="drop-area"
			data-over={over ? "" : undefined}
			disabled={!!uploading}
			aria-busy={!!uploading}
			onClick={() => input.current?.click()}
			onDragOver={(event) => {
				event.preventDefault();
				setOver(true);
			}}
			onDragLeave={() => setOver(false)}
			onDrop={(event) => {
				event.preventDefault();
				setOver(false);
				if (!uploading) receive([...event.dataTransfer.files]);
			}}
		>
			{uploading ? (
				<Spinner size="sm" decorative className="text-primary" />
			) : (
				<UploadIcon className="size-4 text-primary" />
			)}
			{uploading ? (
				<span className="truncate">
					{t("Uploading")} {uploading}
				</span>
			) : (
				t("Drop files or browse")
			)}
		</button>
	);
	const emptyState: ReactNode = term ? (
		<Empty icon={SearchIcon}>{t("Nothing matches")}</Empty>
	) : (
		<Empty icon={FolderIcon} action={dropArea}>
			{t("This folder is empty")}
		</Empty>
	);

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<nav
					aria-label={t("Path")}
					className="flex min-w-0 flex-wrap items-center text-sm"
				>
					<button
						type="button"
						className="row h-9 px-2"
						style={{ color: pathColor(0) }}
						onClick={() => open("/")}
					>
						/
					</button>
					{parts.map((part, index) => (
						<button
							// biome-ignore lint/suspicious/noArrayIndexKey: A part is its depth.
							key={index}
							type="button"
							className="row h-9 px-2 break-all"
							style={{ color: pathColor(index + 1) }}
							aria-current={index === parts.length - 1 ? "page" : undefined}
							onClick={() => open(`/${parts.slice(0, index + 1).join("/")}`)}
						>
							{part}
						</button>
					))}
				</nav>
				<div className="flex flex-wrap items-center gap-2">
					<SearchField
						label={t("Search files")}
						value={search}
						onChange={setSearch}
					/>
					{names && (
						<>
							<button
								type="button"
								className="control"
								onClick={() => setCreating(true)}
							>
								<NewFolderIcon className="size-4 text-primary" />
								{t("Folder")}
							</button>
							<button
								type="button"
								className="control"
								onClick={() => setEditing("new")}
							>
								<FileIcon className="size-4 text-primary" />
								{t("File")}
							</button>
						</>
					)}
				</div>
			</div>
			{!!names?.length && dropArea}
			<input
				ref={input}
				type="file"
				multiple
				hidden
				onChange={(event) => {
					const files = [...(event.target.files ?? [])];
					event.target.value = "";
					receive(files);
				}}
			/>
			{failure && <Failure>{failure}</Failure>}
			{node.error &&
				(instance.status === "Stopped" ? (
					<Empty icon={FolderIcon} action={<StartButton />}>
						{node.error}
					</Empty>
				) : (
					<Failure>{node.error}</Failure>
				))}
			{!node.data && !node.error && <Lines />}
			{node.data && node.data.type !== "directory" && (
				<div className="flex items-center gap-3 text-sm">
					<FileIcon className="size-4 text-muted-foreground" />
					<span className="break-all">{parts.at(-1)}</span>
					<span className="text-muted-foreground tabular-nums">
						{Number.isFinite(node.data.size) ? formatBytes(node.data.size) : ""}
					</span>
					<button
						type="button"
						className="control ml-auto"
						onClick={() => setEditing({ path, name: parts.at(-1) ?? "file" })}
					>
						<RenameIcon className="size-4 text-primary" />
						{t("Edit")}
					</button>
					{download(path, parts.at(-1) ?? "file")}
				</div>
			)}
			{names?.length === 0 && emptyState}
			{!!entries?.length && (
				<ListTab
					label={t("Files")}
					rows={visible}
					columns={columns}
					rowKey={(entry) => entry.name}
					empty={emptyState}
					actions={(entry) => (
						<div className="flex justify-end">
							{entry.type === "file" &&
								download(join(path, entry.name), entry.name)}
							<IconAction
								label={t("Delete {name}", { name: entry.name })}
								icon={DeleteIcon}
								danger
								onClick={() => setRemoving(entry)}
							/>
						</div>
					)}
				/>
			)}
			{creating && (
				<Dialog
					title={t("New folder")}
					submit={t("Create")}
					onClose={() => setCreating(false)}
					onSubmit={async (form) => {
						await check(
							await fetch(url(join(path, String(form.get("name")))), {
								method: "POST",
								headers: { "X-Incus-type": "directory" },
							}),
						);
						node.refresh();
					}}
				>
					<Field label={t("Name")}>
						<input name="name" required pattern="[^\/]+" className="input" />
					</Field>
				</Dialog>
			)}
			{editing && (
				<FileEditor
					key={editing === "new" ? "new" : editing.path}
					instance={instance}
					folder={path}
					file={editing === "new" ? undefined : editing}
					names={names ?? []}
					onClose={() => setEditing(undefined)}
					onDone={node.refresh}
				/>
			)}
			{removing && (
				<ConfirmDialog
					title={t("Delete {name}?", { name: removing.name })}
					submit={t("Delete")}
					onClose={() => setRemoving(undefined)}
					onConfirm={async () => {
						await check(
							await fetch(url(join(path, removing.name)), {
								method: "DELETE",
								headers:
									removing.type === "directory"
										? { "X-Incus-force": "true" }
										: {},
							}),
						);
						node.refresh();
					}}
				>
					{removing.type === "directory" && (
						<p className="text-muted-foreground">
							{t("Everything inside is deleted too.")}
						</p>
					)}
				</ConfirmDialog>
			)}
			{replacing && (
				<ConfirmDialog
					title={t("Replace existing files?")}
					submit={t("Replace")}
					onClose={() => setReplacing(undefined)}
					onConfirm={async () => void upload(replacing)}
				>
					<p className="break-all text-muted-foreground">
						{replacing
							.filter((file) => names?.includes(file.name))
							.map((file) => file.name)
							.join(", ")}
					</p>
				</ConfirmDialog>
			)}
		</div>
	);
}
