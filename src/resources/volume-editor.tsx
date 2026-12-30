// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { TargetSelect } from "@/cluster/location";
import { VolumeBitmaps } from "@/cluster/low-level/bitmaps";
import { path, useList } from "@/create/api";
import { NameInput } from "@/create/form";
import { nameAfter } from "@/create/random-name";
import { useT } from "@/i18n";
import { formatDate, lastSegment } from "@/instance/api";
import { useLoad } from "@/instance/use-load";
import { Checkbox } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { CopyIcon, MoveIcon, RenameIcon, RestoreIcon } from "@/layout/icons";
import { request } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import type { Volume } from "./api.ts";
import { Backups } from "./backup-list.tsx";
import { scopedKey } from "./columns.tsx";
import { post, put, readTagged } from "./editing/api.ts";
import { Collection } from "./editing/collection.tsx";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";
import { Tabs } from "./editing/parts.tsx";
import {
	Choice,
	Expiry,
	expiresAt,
	Field,
	IconAction,
	InlineForm,
	Label,
} from "./editing/ui.tsx";
import { Rename } from "./rename.tsx";
import { NbdAction, RebuildAction } from "./volume-connections.tsx";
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

function SnapshotSize({ url }: { url: string }) {
	const t = useT();
	const { data, error } = useLoad(url, async (signal) => {
		const { metadata } = await request<{ usage?: { used?: number } }>(url, {
			signal,
		});
		return metadata.usage?.used ?? null;
	});
	return (
		<div>
			<Label>{t("Size")}</Label>
			<p className="break-words tabular-nums">
				{error ??
					(data === undefined
						? t("Loading")
						: data === null
							? t("Not measured on this pool")
							: formatBytes(data))}
			</p>
		</div>
	);
}

function Snapshots({ url, volume }: { url: string; volume: string }) {
	const t = useT();
	const [base, query] = url.split("?");
	const [open, setOpen] = useState<{
		kind: "rename" | "restore";
		snapshot: Snapshot;
		refresh(): void;
	}>();
	const one = (snapshot: Snapshot, sub = "") =>
		`${base}/snapshots/${encodeURIComponent(short(snapshot))}${sub}?${query}`;
	return (
		<>
			<Collection<Snapshot>
				label={t("Snapshots")}
				noun="Snapshot"
				url={`${base}/snapshots?${query}`}
				columns={snapshotColumns}
				id={short}
				create={{
					fields: (
						<>
							<Field label={t("Name")}>
								<NameInput
									name="name"
									required={false}
									placeholder={t("Automatic")}
									make={nameAfter(volume)}
								/>
							</Field>
							<Expiry />
						</>
					),
					body: (form) => ({
						name: String(form.get("name")),
						expires_at: expiresAt(form),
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
							label={t("{label} {snapshot}", {
								label: label,
								snapshot: short(snapshot),
							})}
							icon={icon}
							onClick={() => setOpen({ kind, snapshot, refresh })}
						/>
					))
				}
				editor={(snapshot, refresh) => (
					<Definition<Snapshot>
						url={one(snapshot)}
						partial
						writable={["description", "expires_at"]}
						config={false}
						onSaved={refresh}
					>
						{(draft, change) => (
							<>
								<Expiry
									value={draft.expires_at}
									onChange={(expires_at) => change({ expires_at })}
								/>
								<SnapshotSize url={one(snapshot, "/state")} />
							</>
						)}
					</Definition>
				)}
			/>
			{open?.kind === "restore" && (
				<InlineForm
					title={t("Restore {snapshot}?", { snapshot: short(open.snapshot) })}
					submit={t("Restore")}
					danger
					onClose={() => setOpen(undefined)}
					onSubmit={async () => {
						const { etag } = await readTagged(url);
						await put(url, { restore: short(open.snapshot) }, etag);
					}}
				>
					<p className="text-muted-foreground">
						{t("Changes made to")} {volume} {t("since this snapshot are lost.")}
					</p>
				</InlineForm>
			)}
			{open?.kind === "rename" && (
				<InlineForm
					title={t("Rename {snapshot}", { snapshot: short(open.snapshot) })}
					submit={t("Rename")}
					onClose={() => setOpen(undefined)}
					onSubmit={async (form) => {
						await post(one(open.snapshot), { name: String(form.get("name")) });
						open.refresh();
					}}
				>
					<Field label={t("Name")}>
						<input
							name="name"
							required
							defaultValue={short(open.snapshot)}
							className="input"
						/>
					</Field>
				</InlineForm>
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
	const t = useT();
	const [open, setOpen] = useState(false);
	const [member, setMember] = useState("");
	const pools = useList<{ name: string }>(
		open ? path(["storage-pools"], { recursion: "1" }) : undefined,
	).data;
	const projects = useList<{ name: string }>(
		open ? path(["projects"], { recursion: "1" }) : undefined,
	).data;
	const label = copy ? t("Copy") : t("Move");
	const Icon = copy ? CopyIcon : MoveIcon;
	return (
		<>
			<button type="button" className="control" onClick={() => setOpen(true)}>
				<Icon className="size-4 text-muted-foreground" />
				{label}
			</button>
			{open && pools && projects && (
				<InlineForm
					title={t("{label} {name}", { label: label, name: volume.name })}
					submit={label}
					onClose={() => setOpen(false)}
					onSubmit={async (form) => {
						const name = String(form.get("name")).trim();
						const pool = String(form.get("pool"));
						const project = String(form.get("project"));
						const source =
							volume.location && volume.location !== "none"
								? volume.location
								: undefined;
						const migration =
							!copy && !!source && member !== "" && member !== source;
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
						else
							await post(
								migration
									? path(
											[
												"storage-pools",
												volume.pool,
												"volumes",
												volume.type,
												volume.name,
											],
											{ project: volume.project, target: member },
										)
									: url,
								{
									name,
									pool,
									...(project !== volume.project && { project }),
									...(migration && {
										migration: true,
										source: { location: source },
									}),
								},
							);
						done({ name, pool, project });
					}}
				>
					<Field label={t("Name")}>
						<input
							name="name"
							required
							defaultValue={copy ? `${volume.name}-copy` : volume.name}
							className="input"
						/>
					</Field>
					<Choice
						label={t("Pool")}
						name="pool"
						defaultValue={volume.pool}
						values={pools.map(({ name }) => name)}
					/>
					<Choice
						label={t("Project")}
						name="project"
						defaultValue={volume.project}
						values={projects.map(({ name }) => name)}
					/>
					{!copy && <TargetSelect value={member} onChange={setMember} />}
					{copy && (
						<Checkbox
							name="snapshots"
							label={t("Include snapshots")}
							defaultChecked
						/>
					)}
				</InlineForm>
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
	const t = useT();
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
							? t(" of {total} used", { total: formatBytes(usage.data.total) })
							: t(" used")}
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
					<RebuildAction url={sub("rebuild")} name={name} onDone={refresh} />
					{content === "block" && (
						<NbdAction
							url={sub("nbd")}
							name={name}
							command={`incus storage volume nbd ${pool} ${name} --project ${project}`}
						/>
					)}
				</div>
			)}
			<Tabs
				tabs={[
					{
						label: "Configuration",
						content: (
							<Definition<Pick<Volume, "description" | "config">>
								url={url}
								partial={type === "custom"}
								writable={["description", "config"]}
								keys={keys.filter((key) => key.name !== "size")}
								hidden={(key) => key === "size" || key.startsWith("volatile.")}
								onSaved={refresh}
							>
								{(draft, change) =>
									!iso && (
										<label className="block">
											<Label>{t("Size")}</Label>
											<input
												className="input"
												placeholder={t("Unlimited, or such as 10GiB")}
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
							content: (
								<VolumeFiles
									base={sub("files")}
									sftp={{
										// Incus finds the member itself and refuses another target here.
										url: path(
											["storage-pools", pool, "volumes", type, name, "sftp"],
											{ project },
										),
										name,
										command: `incus storage volume file mount ${pool} ${name} --project ${project}`,
									}}
								/>
							),
						},
					content === "block" && {
						label: "Bitmaps",
						content: (
							<VolumeBitmaps
								pool={pool}
								type={type}
								name={name}
								project={project}
								location={location}
							/>
						),
					},
				]}
			/>
		</div>
	);
}
