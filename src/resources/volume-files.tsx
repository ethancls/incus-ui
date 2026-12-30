// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { translate, useT } from "@/i18n";
import { message } from "@/instance/api";
import { useLoad } from "@/instance/use-load";
import {
	DeleteIcon,
	DownloadIcon,
	FileIcon,
	FolderIcon,
	NewFolderIcon,
	UploadIcon,
} from "@/layout/icons";
import { Spinner } from "@/layout/spinner";
import { Empty } from "@/monitoring/panels";
import { readText } from "./editing/api.ts";
import {
	Download,
	Failure,
	Field,
	IconAction,
	InlineForm,
	Lines,
} from "./editing/ui.tsx";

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
	throw new Error(
		body?.error ||
			translate("Incus answered {status}.", { status: response.status }),
	);
}

/** The files of a custom filesystem volume; `base` is its files address with a query. */
export function VolumeFiles({ base }: { base: string }) {
	const t = useT();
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
				<nav
					aria-label={t("Path")}
					className="flex min-w-0 flex-wrap items-center"
				>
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
				{!creating && (
					<button
						type="button"
						className="control"
						onClick={() => setCreating(true)}
					>
						<NewFolderIcon className="size-4 text-muted-foreground" />
						{t("Folder")}
					</button>
				)}
			</div>
			{creating && (
				<InlineForm
					title={t("New folder")}
					submit={t("Create")}
					onClose={() => setCreating(false)}
					onSubmit={async (form) => {
						await send(url(join(path, String(form.get("name")))), {
							method: "POST",
							headers: { "X-Incus-type": "directory" },
						});
						refresh();
					}}
				>
					<Field label={t("Name")}>
						<input name="name" required pattern="[^\/]+" className="input" />
					</Field>
				</InlineForm>
			)}
			<label
				className="drop-area"
				onDragOver={(event) => event.preventDefault()}
				onDrop={(event) => {
					event.preventDefault();
					if (!busy) void upload([...event.dataTransfer.files]);
				}}
			>
				{busy ? (
					<Spinner size="sm" decorative />
				) : (
					<UploadIcon className="size-4 text-muted-foreground" />
				)}
				{busy ? t("Uploading {busy}", { busy: busy }) : t("Upload files")}
				<input
					type="file"
					aria-label={t("Files to upload")}
					multiple
					disabled={!!busy}
					className="sr-only"
					onChange={(event) => {
						const files = [...(event.target.files ?? [])];
						event.target.value = "";
						void upload(files);
					}}
				/>
			</label>
			{(failure || error) && <Failure>{failure || error}</Failure>}
			{!data && !error && <Lines />}
			{data?.length === 0 && !creating && (
				<Empty>{t("This folder is empty")}</Empty>
			)}
			{!!data?.length && (
				<ul className="striped">
					{data.map((entry) => {
						const Icon = entry.directory ? FolderIcon : FileIcon;
						const target = join(path, entry.name);
						const icon = (
							<Icon
								className={`size-4 shrink-0 ${entry.directory ? "text-foreground" : "text-muted-foreground"}`}
							/>
						);
						if (removing?.name === entry.name)
							return (
								<li key={entry.name}>
									<InlineForm
										title={t("Delete {name}?", { name: removing.name })}
										submit={t("Delete")}
										danger
										onClose={() => setRemoving(undefined)}
										onSubmit={async () => {
											await send(url(join(path, removing.name)), {
												method: "DELETE",
												headers: removing.directory
													? { "X-Incus-force": "true" }
													: {},
											});
											refresh();
										}}
									>
										{removing.directory && (
											<p className="text-muted-foreground">
												{t("Everything inside is deleted too.")}
											</p>
										)}
									</InlineForm>
								</li>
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
									<Download
										label={t("Download {name}", { name: entry.name })}
										icon={DownloadIcon}
										href={url(target)}
										name={entry.name}
									/>
								)}
								<IconAction
									label={t("Delete {name}", { name: entry.name })}
									icon={DeleteIcon}
									danger
									onClick={() => setRemoving(entry)}
								/>
							</li>
						);
					})}
				</ul>
			)}
		</div>
	);
}
