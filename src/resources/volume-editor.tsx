// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { path, useList } from "@/create/api";
import { formatDate, lastSegment } from "@/instance/api";
import { Expiry, fromInput, toLocalInput } from "@/instance/snapshots";
import { Check, Field, IconAction } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import type { Column } from "@/layout/data-table";
import { CopyIcon, MoveIcon, RenameIcon, RestoreIcon } from "@/layout/icons";
import { request } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import type { Volume } from "./api.ts";
import { Backups } from "./backup-list.tsx";
import { scopedKey } from "./columns.tsx";
import { post, put } from "./editing/api.ts";
import { Collection } from "./editing/collection.tsx";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";
import { Modal, Tabs } from "./editing/parts.tsx";
import { Rename } from "./rename.tsx";
import { VolumeFiles } from "./volume-files.tsx";

type Located = Volume & { location?: string };

interface Snapshot {
	name: string;
	description: string;
	created_at: string;
	expires_at: string;
}

const short = (snapshot: Snapshot) => lastSegment(snapshot.name);

const snapshotColumns: Column<Snapshot>[] = [
	{ key: "name", label: "Name", value: short },
	{
		key: "created",
		label: "Created",
		value: (s) => s.created_at,
		cell: (s) => formatDate(s.created_at),
	},
	{
		key: "expires",
		label: "Expires",
		value: (s) => s.expires_at,
		cell: (s) => formatDate(s.expires_at),
	},
];

function Snapshots({ url, volume }: { url: string; volume: string }) {
	const [base, query] = url.split("?");
	const [open, setOpen] = useState<{
		kind: "rename" | "restore";
		snapshot: Snapshot;
		refresh(): void;
	}>();
	const one = (snapshot: Snapshot) =>
		`${base}/snapshots/${encodeURIComponent(short(snapshot))}?${query}`;
	return (
		<>
			<Collection<Snapshot>
				label="Snapshots"
				noun="Snapshot"
				url={`${base}/snapshots?${query}`}
				columns={snapshotColumns}
				id={short}
				create={{
					fields: (
						<>
							<Field label="Name">
								<input name="name" placeholder="Automatic" className="input" />
							</Field>
							<Expiry />
						</>
					),
					body: (form) => ({
						name: String(form.get("name")),
						...(form.get("expires") && {
							expires_at: fromInput(form.get("expires")),
						}),
					}),
				}}
				actions={(snapshot, refresh) =>
					(
						[
							["restore", "Restore", RestoreIcon],
							["rename", "Rename", RenameIcon],
						] as const
					).map(([kind, label, icon]) => (
						<IconAction
							key={kind}
							label={`${label} ${short(snapshot)}`}
							icon={icon}
							onClick={() => setOpen({ kind, snapshot, refresh })}
						/>
					))
				}
				editor={(snapshot, refresh) => (
					<Definition<Snapshot>
						url={one(snapshot)}
						writable={["description", "expires_at"]}
						config={false}
						onSaved={refresh}
					>
						{(draft, change) => (
							<label className="block">
								<span className="mb-1 block text-[13px] text-muted-foreground">
									Expires
								</span>
								<input
									type="datetime-local"
									className="input"
									defaultValue={toLocalInput(draft.expires_at)}
									onChange={(e) =>
										change({ expires_at: fromInput(e.target.value) })
									}
								/>
							</label>
						)}
					</Definition>
				)}
			/>
			{open?.kind === "restore" && (
				<Modal
					title={`Restore ${short(open.snapshot)}?`}
					submit="Restore"
					danger
					onClose={() => setOpen(undefined)}
					onSubmit={() => put(url, { restore: short(open.snapshot) }, "")}
				>
					<p className="text-muted-foreground">
						Changes made to {volume} since this snapshot are lost.
					</p>
				</Modal>
			)}
			{open?.kind === "rename" && (
				<Modal
					title={`Rename ${short(open.snapshot)}`}
					submit="Rename"
					onClose={() => setOpen(undefined)}
					onSubmit={async (form) => {
						await post(one(open.snapshot), { name: String(form.get("name")) });
						open.refresh();
					}}
				>
					<Field label="Name">
						<input
							name="name"
							required
							defaultValue={short(open.snapshot)}
							className="input"
						/>
					</Field>
				</Modal>
			)}
		</>
	);
}

/** Moves or copies a custom volume to a name, pool and project. */
function Transfer({
	volume,
	url,
	copy,
	done,
}: {
	volume: Located;
	url: string;
	copy: boolean;
	done(next: Pick<Volume, "name" | "pool" | "project">): void;
}) {
	const [open, setOpen] = useState(false);
	const pools = useList<{ name: string }>(
		open ? path(["storage-pools"], { recursion: "1" }) : undefined,
	).data;
	const projects = useList<{ name: string }>(
		open ? path(["projects"], { recursion: "1" }) : undefined,
	).data;
	const label = copy ? "Copy" : "Move";
	const Icon = copy ? CopyIcon : MoveIcon;
	return (
		<>
			<button type="button" className="control" onClick={() => setOpen(true)}>
				<Icon className="size-4 text-primary" />
				{label}
			</button>
			{open && pools && projects && (
				<Modal
					title={`${label} ${volume.name}`}
					submit={label}
					onClose={() => setOpen(false)}
					onSubmit={async (form) => {
						const name = String(form.get("name")).trim();
						const pool = String(form.get("pool"));
						const project = String(form.get("project"));
						if (copy)
							await post(
								path(["storage-pools", pool, "volumes", "custom"], { project }),
								{
									name,
									type: "custom",
									content_type: volume.content_type,
									source: {
										type: "copy",
										name: volume.name,
										pool: volume.pool,
										project: volume.project,
										volume_only: !form.get("snapshots"),
									},
								},
							);
						else await post(url, { name, pool, project });
						done({ name, pool, project });
					}}
				>
					<Field label="Name">
						<input
							name="name"
							required
							defaultValue={copy ? `${volume.name}-copy` : volume.name}
							className="input"
						/>
					</Field>
					<Field label="Pool">
						<select
							name="pool"
							defaultValue={volume.pool}
							className="input cursor-pointer"
						>
							{pools.map(({ name }) => (
								<option key={name}>{name}</option>
							))}
						</select>
					</Field>
					<Field label="Project">
						<select
							name="project"
							defaultValue={volume.project}
							className="input cursor-pointer"
						>
							{projects.map(({ name }) => (
								<option key={name}>{name}</option>
							))}
						</select>
					</Field>
					{copy && (
						<Check name="snapshots" label="Include snapshots" defaultChecked />
					)}
				</Modal>
			)}
		</>
	);
}

export function VolumeEditor({
	volume,
	refresh,
	open,
}: {
	volume: Located;
	refresh(): void;
	open(id: string): void;
}) {
	const { name, pool, project, type, content_type: content, location } = volume;
	const target = location && location !== "none" ? location : undefined;
	const sub = (...parts: string[]) =>
		path(["storage-pools", pool, "volumes", type, name, ...parts], {
			project,
			target,
		});
	const url = sub();
	const driver = useList<{ name: string; driver: string }>(
		path(["storage-pools"], { recursion: "1" }),
	).data?.find((item) => item.name === pool)?.driver;
	const keys = useKeys(driver ? `storage_volume_${driver}` : "");
	const usage = useLoad(sub("state"), async (signal) => {
		const { metadata } = await request<{
			usage?: { used: number; total?: number };
		}>(sub("state"), { signal });
		return metadata.usage ?? null;
	});
	const custom = type === "custom" && !name.includes("/");
	const iso = content === "iso";
	const moved = (next: Pick<Volume, "name" | "pool" | "project">) => {
		refresh();
		open(scopedKey({ ...next, type }));
	};
	return (
		<div className="space-y-5">
			{!!usage.data?.used && (
				<p className="tabular-nums">
					{formatBytes(usage.data.used)}
					<span className="text-muted-foreground">
						{usage.data.total
							? ` of ${formatBytes(usage.data.total)} used`
							: " used"}
					</span>
				</p>
			)}
			{custom && (
				<div className="flex flex-wrap gap-2">
					<Rename
						url={url}
						name={name}
						done={(next) => moved({ name: next, pool, project })}
					/>
					<Transfer volume={volume} url={url} copy={false} done={moved} />
					<Transfer volume={volume} url={url} copy done={moved} />
				</div>
			)}
			<Tabs
				tabs={[
					{
						label: "Configuration",
						content: (
							<Definition<Pick<Volume, "description" | "config">>
								url={url}
								writable={["description", "config"]}
								keys={keys.filter((key) => key.name !== "size")}
								hidden={(key) => key === "size" || key.startsWith("volatile.")}
								onSaved={refresh}
							>
								{(draft, change) =>
									!iso && (
										<label className="block">
											<span className="mb-1 block text-[13px] text-muted-foreground">
												Size
											</span>
											<input
												className="input"
												placeholder="Unlimited, or such as 10GiB"
												defaultValue={draft.config?.size ?? ""}
												onChange={(e) => {
													const { size: _, ...rest } = draft.config ?? {};
													change({
														config: e.target.value
															? { ...rest, size: e.target.value }
															: rest,
													});
												}}
											/>
										</label>
									)
								}
							</Definition>
						),
					},
					custom &&
						!iso && {
							label: "Snapshots",
							content: <Snapshots url={url} volume={name} />,
						},
					custom &&
						!iso && {
							label: "Backups",
							content: <Backups url={sub("backups")} owner={name} volume />,
						},
					custom &&
						content === "filesystem" && {
							label: "Files",
							content: <VolumeFiles base={sub("files")} />,
						},
				]}
			/>
		</div>
	);
}
