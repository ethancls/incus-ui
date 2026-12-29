// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Hint } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import {
	DeleteIcon,
	DownloadIcon,
	FileIcon,
	FolderIcon,
	NewFolderIcon,
	SymlinkIcon,
	UploadIcon,
} from "@/layout/icons";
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

const join = (folder: string, name: string) =>
	`${folder.replace(/\/$/, "")}/${name}`;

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
	throw new Error(body?.error || `Incus answered ${response.status}.`);
}

export function InstanceFiles() {
	const { instance } = useInstance();
	const navigate = useNavigate();
	const search: { path?: string } = useSearch({ strict: false });
	const path = search.path || "/";
	const url = (target: string) =>
		instancePath(instance, `/files?path=${encodeURIComponent(target)}`);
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
		const worker = async () => {
			for (;;) {
				const name = queue.shift();
				if (name === undefined || abort.signal.aborted) return;
				try {
					const { headers } = await check(
						await fetch(
							instancePath(
								instance,
								`/files?path=${encodeURIComponent(join(path, name))}`,
							),
							{ method: "HEAD", signal: abort.signal, cache: "no-store" },
						),
					);
					const type = headers.get("x-incus-type") ?? undefined;
					const entry = {
						name,
						type,
						mode: headers.get("x-incus-mode") ?? undefined,
						owner: `${headers.get("x-incus-uid")}:${headers.get("x-incus-gid")}`,
						size:
							type === "file"
								? Number(headers.get("content-length"))
								: undefined,
					};
					setDetails((current) => ({ ...current, [name]: entry }));
				} catch {
					// The row stays with its name only.
				}
			}
		};
		for (let index = 0; index < 6; index++) void worker();
		return () => abort.abort();
		// The instance object changes on every poll; only its identity matters here.
	}, [names, path, instance.name, instance.project]);

	const [creating, setCreating] = useState(false);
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
	const follow = async (entry: Entry) => {
		const target = join(path, entry.name);
		if (entry.type !== "symlink") return open(target);
		try {
			open(
				resolve(
					path,
					(await readText(url(target), new AbortController().signal)).trim(),
				),
			);
		} catch (cause) {
			setFailure(message(cause));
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
			cell: ({ size }) => formatBytes(size),
		},
		{ key: "mode", label: "Mode", value: ({ mode }) => mode },
		{ key: "owner", label: "Owner", value: ({ owner }) => owner },
	];
	const parts = path.split("/").filter(Boolean);
	const download = (target: string, name: string) => (
		<Hint text="Download">
			<a
				className="icon-button pointer-coarse:size-11"
				aria-label={`Download ${name}`}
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
			<UploadIcon className="size-4 text-primary" />
			{uploading ? (
				<span className="animate-pulse truncate">Uploading {uploading}</span>
			) : (
				"Drop files or browse"
			)}
		</button>
	);

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<nav
					aria-label="Path"
					className="flex min-w-0 flex-wrap items-center text-sm"
				>
					<button
						type="button"
						className="row h-9 px-2"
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
							aria-current={index === parts.length - 1 ? "page" : undefined}
							onClick={() => open(`/${parts.slice(0, index + 1).join("/")}`)}
						>
							{part}
						</button>
					))}
				</nav>
				{names && (
					<div className="flex items-center gap-2">
						<button
							type="button"
							className="control"
							onClick={() => setCreating(true)}
						>
							<NewFolderIcon className="size-4 text-primary" />
							Folder
						</button>
					</div>
				)}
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
						{formatBytes(node.data.size)}
					</span>
					{download(path, parts.at(-1) ?? "file")}
				</div>
			)}
			{names?.length === 0 && (
				<Empty icon={FolderIcon} action={dropArea}>
					This folder is empty
				</Empty>
			)}
			{!!entries?.length && (
				<ListTab
					label="Files"
					rows={entries}
					columns={columns}
					rowKey={(entry) => entry.name}
					actions={(entry) => (
						<div className="flex justify-end">
							{entry.type === "file" &&
								download(join(path, entry.name), entry.name)}
							<IconAction
								label={`Delete ${entry.name}`}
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
					title="New folder"
					submit="Create"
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
					<Field label="Name">
						<input name="name" required pattern="[^\/]+" className="input" />
					</Field>
				</Dialog>
			)}
			{removing && (
				<Dialog
					title={`Delete ${removing.name}?`}
					submit="Delete"
					danger
					onClose={() => setRemoving(undefined)}
					onSubmit={async () => {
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
							Everything inside is deleted too.
						</p>
					)}
				</Dialog>
			)}
			{replacing && (
				<Dialog
					title="Replace existing files?"
					submit="Replace"
					danger
					onClose={() => setReplacing(undefined)}
					onSubmit={async () => void upload(replacing)}
				>
					<p className="break-all text-muted-foreground">
						{replacing
							.filter((file) => names?.includes(file.name))
							.map((file) => file.name)
							.join(", ")}
					</p>
				</Dialog>
			)}
		</div>
	);
}
