// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useRef, useState } from "react";
import { message } from "@/instance/api";
import { Failure, Field, IconAction, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import {
	DeleteIcon,
	DownloadIcon,
	FileIcon,
	FolderIcon,
	NewFolderIcon,
	UploadIcon,
} from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import { readText } from "./editing/api.ts";
import { Modal } from "./editing/parts.tsx";

interface Entry {
	name: string;
	directory: boolean;
}

const join = (folder: string, name: string) =>
	`${folder.replace(/\/$/, "")}/${name}`;

async function send(url: string, init: RequestInit) {
	const response = await fetch(url, { credentials: "include", ...init });
	if (response.ok) return response;
	const body = await response.json().catch(() => undefined);
	throw new Error(body?.error || `Incus answered ${response.status}.`);
}

/** The files of a custom filesystem volume; `base` is its files address with a query. */
export function VolumeFiles({ base }: { base: string }) {
	const [path, setPath] = useState("/");
	const url = (target: string) => `${base}&path=${encodeURIComponent(target)}`;
	const { data, error, refresh } = useLoad(url(path), async (signal) => {
		const body = JSON.parse(await readText(url(path), signal));
		const names = ((body.metadata ?? []) as string[]).sort();
		return Promise.all(
			names.map(async (name): Promise<Entry> => {
				const head = await fetch(url(join(path, name)), {
					method: "HEAD",
					credentials: "include",
					cache: "no-store",
					signal,
				});
				return {
					name,
					directory: head.headers.get("x-incus-type") === "directory",
				};
			}),
		);
	});
	const [creating, setCreating] = useState(false);
	const [removing, setRemoving] = useState<Entry>();
	const [busy, setBusy] = useState<string>();
	const [failure, setFailure] = useState<string>();
	const input = useRef<HTMLInputElement>(null);
	const parts = path.split("/").filter(Boolean);

	const upload = async (files: File[]) => {
		setFailure(undefined);
		try {
			for (const file of files) {
				setBusy(file.name);
				await send(url(join(path, file.name)), {
					method: "POST",
					headers: {
						"Content-Type": "application/octet-stream",
						"X-Incus-type": "file",
						"X-Incus-write": "overwrite",
					},
					body: file,
				});
			}
		} catch (cause) {
			setFailure(message(cause));
		}
		setBusy(undefined);
		refresh();
	};

	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<nav aria-label="Path" className="flex min-w-0 flex-wrap items-center">
					<button
						type="button"
						className="row h-8 px-2"
						onClick={() => setPath("/")}
					>
						/
					</button>
					{parts.map((part, index) => (
						<button
							// biome-ignore lint/suspicious/noArrayIndexKey: A part is its depth.
							key={index}
							type="button"
							className="row h-8 px-2 break-all"
							onClick={() => setPath(`/${parts.slice(0, index + 1).join("/")}`)}
						>
							{part}
						</button>
					))}
				</nav>
				<div className="flex items-center gap-2">
					{busy && (
						<output className="animate-pulse truncate">Uploading {busy}</output>
					)}
					<button
						type="button"
						className="control"
						onClick={() => setCreating(true)}
					>
						<NewFolderIcon className="size-4 text-primary" />
						Folder
					</button>
					<button
						type="button"
						className="control"
						disabled={!!busy}
						onClick={() => input.current?.click()}
					>
						<UploadIcon className="size-4 text-primary" />
						Upload
					</button>
					<input
						ref={input}
						type="file"
						aria-label="Files to upload"
						multiple
						hidden
						onChange={(event) => {
							const files = [...(event.target.files ?? [])];
							event.target.value = "";
							void upload(files);
						}}
					/>
				</div>
			</div>
			{(failure || error) && <Failure>{failure || error}</Failure>}
			{!data && !error && <Lines />}
			{data?.length === 0 && <Empty>This folder is empty</Empty>}
			{!!data?.length && (
				<ul className="striped">
					{data.map((entry) => {
						const Icon = entry.directory ? FolderIcon : FileIcon;
						const target = join(path, entry.name);
						const icon = (
							<Icon
								className={`size-4 shrink-0 ${entry.directory ? "text-primary" : "text-muted-foreground"}`}
							/>
						);
						return (
							<li
								key={entry.name}
								className="flex items-center gap-2 rounded-lg px-3 py-1"
							>
								<span className="flex min-w-0 flex-1 items-center gap-3">
									{icon}
									{entry.directory ? (
										<button
											type="button"
											className="item-link break-all text-left"
											onClick={() => setPath(target)}
										>
											{entry.name}
										</button>
									) : (
										<span className="break-all">{entry.name}</span>
									)}
								</span>
								{!entry.directory && (
									<a
										className="icon-button pointer-coarse:size-11"
										title="Download"
										aria-label={`Download ${entry.name}`}
										href={url(target)}
										download={entry.name}
									>
										<DownloadIcon className="size-4" />
									</a>
								)}
								<IconAction
									label={`Delete ${entry.name}`}
									icon={DeleteIcon}
									danger
									onClick={() => setRemoving(entry)}
								/>
							</li>
						);
					})}
				</ul>
			)}
			{creating && (
				<Modal
					title="New folder"
					submit="Create"
					onClose={() => setCreating(false)}
					onSubmit={async (form) => {
						await send(url(join(path, String(form.get("name")))), {
							method: "POST",
							headers: { "X-Incus-type": "directory" },
						});
						refresh();
					}}
				>
					<Field label="Name">
						<input name="name" required pattern="[^\/]+" className="input" />
					</Field>
				</Modal>
			)}
			{removing && (
				<Modal
					title={`Delete ${removing.name}?`}
					submit="Delete"
					danger
					onClose={() => setRemoving(undefined)}
					onSubmit={async () => {
						await send(url(join(path, removing.name)), {
							method: "DELETE",
							headers: removing.directory ? { "X-Incus-force": "true" } : {},
						});
						refresh();
					}}
				>
					{removing.directory && (
						<p className="text-muted-foreground">
							Everything inside is deleted too.
						</p>
					)}
				</Modal>
			)}
		</div>
	);
}
