// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { translate, useT } from "@/i18n";
import { useLoad } from "@/instance/use-load";
import { type Column, DataTable } from "@/layout/data-table";
import {
	DownloadIcon,
	FileIcon,
	FolderIcon,
	NewFolderIcon,
} from "@/layout/icons";
import { useRemoval } from "@/layout/removal";
import { UploadArea } from "@/layout/upload-area";
import { Empty } from "@/monitoring/panels";
import { readText } from "./editing/api.ts";
import { Download, Failure, Field, InlineForm, Lines } from "./editing/ui.tsx";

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
	const [failure, setFailure] = useState<string>();
	const parts = path.split("/").filter(Boolean);
	const removal = useRemoval<Entry>({
		rows: data,
		// The same name in another folder is another file.
		rowKey: ({ name }) => join(path, name),
		rowLabel: ({ name }) => name,
		remove: ({ name, directory }) =>
			send(url(join(path, name)), {
				method: "DELETE",
				headers: directory ? { "X-Incus-force": "true" } : {},
			}),
		note: (entries) =>
			entries.some(({ directory }) => directory) ? (
				<p className="text-muted-foreground">
					{t("Everything inside is deleted too.")}
				</p>
			) : undefined,
		onDone: refresh,
	});
	const columns: Column<Entry>[] = [
		{
			key: "name",
			label: "Name",
			value: ({ directory, name }) => `${directory ? 0 : 1}${name}`,
			cell: ({ directory, name }) => {
				const Icon = directory ? FolderIcon : FileIcon;
				const content = (
					<>
						<Icon
							className={`size-4! shrink-0 ${directory ? "text-primary" : "text-muted-foreground"}`}
						/>
						<span className="break-all">{name}</span>
					</>
				);
				return directory ? (
					<button
						type="button"
						className="item-link gap-3! text-left"
						onClick={() => setPath(join(path, name))}
					>
						{content}
					</button>
				) : (
					<span className="inline-flex min-h-9 items-center gap-3">
						{content}
					</span>
				);
			},
		},
	];

	return (
		<div className="space-y-3">
			{removal.problems}
			<div className="list-toolbar flex min-h-9 flex-wrap items-center justify-between gap-2">
				{removal.bar}
				<nav
					aria-label={t("Path")}
					className="gives-way flex min-w-0 flex-wrap items-center"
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
						className="control gives-way"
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
			<UploadArea
				names={data?.map(({ name }) => name)}
				send={(file) =>
					send(url(join(path, file.name)), {
						method: "POST",
						headers: {
							"Content-Type": "application/octet-stream",
							"X-Incus-type": "file",
							"X-Incus-write": "overwrite",
						},
						body: file,
					})
				}
				onFailure={setFailure}
				onDone={refresh}
			/>
			{(failure || error) && <Failure>{failure || error}</Failure>}
			{!data && !error && <Lines />}
			{data?.length === 0 && !creating && (
				<Empty>{t("This folder is empty")}</Empty>
			)}
			{!!data?.length && (
				<DataTable
					label={t("Files")}
					rows={data}
					columns={columns}
					rowKey={({ name }) => join(path, name)}
					rowLabel={({ name }) => name}
					selected={removal.selected}
					onSelect={removal.onSelect}
					reveal
					actions={({ directory, name }) =>
						!directory && (
							<Download
								label={t("Download {name}", { name })}
								icon={DownloadIcon}
								href={url(join(path, name))}
								name={name}
							/>
						)
					}
				/>
			)}
			{removal.dialog}
		</div>
	);
}
