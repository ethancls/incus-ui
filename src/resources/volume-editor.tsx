// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { TargetSelect } from "@/cluster/location";
import { VolumeBitmaps } from "@/cluster/low-level/bitmaps";
import { path, useList } from "@/create/api";
import { useLead } from "@/create/common";
import type { Place } from "@/files/source";
import { useT } from "@/i18n";
import { lastSegment } from "@/instance/api";
import { rowPathFor, SnapshotList, type SnapshotRow } from "@/instance/entries";
import { DrawerForm } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { Checkbox, Glyph } from "@/layout/controls";
import { CopyIcon, MoveIcon } from "@/layout/icons";
import { Group, Groups, Row } from "@/layout/pairs";
import { useReadOnly } from "@/layout/read-only";
import { handOver } from "@/layout/task";
import { request } from "@/monitoring/api";
import { formatBytes, formatSize, fromGib, toGib } from "@/monitoring/format";
import type { Volume } from "./api.ts";
import { Backups } from "./backup-list.tsx";
import { scopedKey } from "./columns.tsx";
import { destroy, patch, post, put, readTagged } from "./editing/api.ts";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";
import { Tabs } from "./editing/parts.tsx";
import { Choice, Field, Label } from "./editing/ui.tsx";
import { Rename } from "./rename.tsx";
import { NbdAction, RebuildAction } from "./volume-connections.tsx";
import { VolumeFiles } from "./volume-files.tsx";
import { wordFor } from "./words.ts";

type Located = Volume & { location?: string };

interface Snapshot extends SnapshotRow {
	description: string;
}

const short = (snapshot: Snapshot) => lastSegment(snapshot.name);

function VolumeSnapshotSize({ url }: { url: string }) {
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

function VolumeSnapshots({
	listUrl,
	volumeUrl,
	volume,
}: {
	listUrl: string;
	volumeUrl: string;
	volume: string;
}) {
	const t = useT();
	const rowPath = (row: Snapshot, name?: string) =>
		rowPathFor(listUrl, name ?? short(row));
	return (
		<SnapshotList<Snapshot>
			url={listUrl}
			rowName={short}
			extra={(row) => (
				<VolumeSnapshotSize url={rowPathFor(listUrl, short(row), "/state")} />
			)}
			restoreNote={() => (
				<p className="text-muted-foreground">
					{t("Changes made to")} {volume} {t("since this snapshot are lost.")}
				</p>
			)}
			save={async (row, next) => {
				const current = short(row);
				if (next.name !== current)
					await post(rowPath(row), { name: next.name });
				if (next.expires_at !== row.expires_at) {
					const target = rowPath(row, next.name);
					const { etag } = await readTagged<Snapshot>(target);
					await patch(target, { expires_at: next.expires_at }, etag);
				}
			}}
			restore={async (row, _, report) => {
				const { etag } = await readTagged(volumeUrl);
				await put(volumeUrl, { restore: short(row) }, etag, report);
			}}
			remove={(row) => destroy(rowPath(row))}
		/>
	);
}

type Destination = Pick<Volume, "name" | "pool" | "project">;

/** Moves or copies a custom volume to a name, pool and project. */
function TransferDrawer({
	volume,
	url,
	copy,
	onClose,
	here,
	done,
}: {
	volume: Located;
	url: string;
	copy: boolean;
	onClose(): void;
	/** Whether this volume is still the one being looked at. */
	here(): boolean;
	done(next: Destination): void;
}) {
	const t = useT();
	const lead = useLead();
	const first = copy ? `${volume.name}-copy` : volume.name;
	const [name, setName] = useState(first);
	const [pool, setPool] = useState(volume.pool);
	const [project, setProject] = useState(volume.project);
	const [member, setMember] = useState("");
	const [snapshots, setSnapshots] = useState(true);
	const pools = useList<{ name: string }>(
		path(["storage-pools"], { recursion: "1" }),
	);
	const projects = useList<{ name: string }>(
		path(["projects"], { recursion: "1" }),
	);
	const next = { name: name.trim(), pool, project };
	const elsewhere =
		next.name !== first ||
		pool !== volume.pool ||
		project !== volume.project ||
		!!member;
	const source =
		volume.location && volume.location !== "none" ? volume.location : undefined;
	const migration = !copy && !!source && member !== "" && member !== source;
	return (
		<DrawerForm
			title={t(copy ? "Copy {name}" : "Move {name}", { name: volume.name })}
			submit={copy ? t("Copy") : t("Move")}
			dirty={copy || elsewhere}
			changed={elsewhere || !snapshots}
			submitDisabled={!next.name}
			onClose={onClose}
			onSubmit={async () => {
				const { name } = volume;
				const show = () =>
					lead(
						project,
						volume.content_type === "iso" ? "storage/isos" : "storage/volumes",
						{ item: scopedKey({ ...next, type: volume.type }) },
					);
				await handOver(
					{
						icon: copy ? CopyIcon : MoveIcon,
						title: t(copy ? "Copying {name}" : "Moving {name}", { name }),
						done: t(copy ? "{name} copied" : "{name} moved", { name }),
						failed: t(
							copy ? "Could not copy {name}" : "Could not move {name}",
							{ name },
						),
						open: () =>
							copy || !here() ? { label: t("Open"), run: show } : undefined,
					},
					(report) =>
						copy
							? post(
									path(["storage-pools", pool, "volumes", "custom"], {
										project,
									}),
									{
										name: next.name,
										type: "custom",
										content_type: volume.content_type,
										source: {
											type: "copy",
											name,
											pool: volume.pool,
											project: volume.project,
											volume_only: !snapshots,
										},
									},
									report,
								)
							: post(
									migration
										? path(
												[
													"storage-pools",
													volume.pool,
													"volumes",
													volume.type,
													name,
												],
												{ project: volume.project, target: member },
											)
										: url,
									{
										name: next.name,
										pool,
										...(project !== volume.project && { project }),
										...(migration && {
											migration: true,
											source: { location: source },
										}),
									},
									report,
								),
					(worked) => {
						if (worked && !copy && here()) done(next);
					},
				);
			}}
		>
			<Field label={t("Name")}>
				<input
					className="input"
					spellCheck={false}
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field>
			<Choice
				label={t("Project")}
				value={project}
				onChange={setProject}
				values={projects.data?.map((item) => item.name) ?? [project]}
			/>
			<Choice
				label={t("Storage pool")}
				value={pool}
				onChange={setPool}
				values={pools.data?.map((item) => item.name) ?? [pool]}
			/>
			{copy ? (
				<Checkbox
					label={t("Include snapshots")}
					checked={snapshots}
					onChange={setSnapshots}
				/>
			) : (
				<TargetSelect value={member} onChange={setMember} />
			)}
		</DrawerForm>
	);
}

/** The size in GiB, as when the volume is created. */
function SizeField({
	size,
	onChange,
}: {
	size: string | undefined;
	onChange(size: string): void;
}) {
	const t = useT();
	const [text, setText] = useState(() => toGib(size));
	return (
		<Field label="Size (GiB)">
			<input
				className="input"
				inputMode="decimal"
				placeholder={t("Unlimited")}
				value={text}
				onChange={(event) => {
					const next = event.target.value.replace(",", ".");
					setText(next);
					onChange(fromGib(next));
				}}
			/>
		</Field>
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
	const readOnly = useReadOnly();
	const custom = type === "custom" && !name.includes("/");
	const iso = content === "iso";
	const page = useRef<HTMLDivElement>(null);
	const [transfer, setTransfer] = useState<"move" | "copy">();
	const { path: folder, file }: Place = useSearch({ strict: false });
	const navigate = useNavigate();
	const openPlace = (place: Place, replace = false) =>
		void navigate({
			to: ".",
			search: (({ path: _path, file: _file, ...others }: object & Place) => ({
				...others,
				...place,
			})) as never,
			replace,
		});
	const files = (
		<VolumeFiles
			base={sub("files")}
			place={{ path: folder, file }}
			onOpen={openPlace}
		/>
	);
	const moved = (next: Destination) => {
		refresh();
		open(scopedKey({ ...next, type }));
	};
	if (file !== undefined) return files;
	return (
		<div ref={page} className="space-y-6">
			<Groups>
				<Group title={t("Details")}>
					<Row label={t("Type")}>{wordFor(type)}</Row>
					<Row label={t("Content")}>{wordFor(content)}</Row>
					<Row label={t("Project")}>{project}</Row>
					{target && <Row label={t("Location")}>{target}</Row>}
				</Group>
				<Group title={t("Space")}>
					<Row label={t("Pool")}>
						<Link
							to="/storage-pools"
							search={{ pool } as never}
							className="item-link"
						>
							{pool}
							<Glyph name="open" />
						</Link>
					</Row>
					{!!usage.data?.used && (
						<Row label={t("Used")}>{formatBytes(usage.data.used)}</Row>
					)}
					<Row label={iso ? t("Size") : t("Size limit")}>
						{usage.data?.total
							? formatBytes(usage.data.total)
							: formatSize(volume.config?.size)}
					</Row>
				</Group>
			</Groups>
			{custom && !readOnly && (
				<div className="flex flex-wrap items-end gap-2">
					<div className="max-sm:w-full">
						<Rename
							url={url}
							name={name}
							done={(next) => moved({ name: next, pool, project })}
						/>
					</div>
					<button
						type="button"
						className="control"
						onClick={() => setTransfer("move")}
					>
						<MoveIcon className="size-4 text-muted-foreground" />
						{t("Move")}
					</button>
					<button
						type="button"
						className="control"
						onClick={() => setTransfer("copy")}
					>
						<CopyIcon className="size-4 text-muted-foreground" />
						{t("Copy")}
					</button>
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
				initial={folder === undefined ? undefined : "Files"}
				onChoose={(label) => {
					if (label === "Files") openPlace({ path: "/" }, true);
					else if (folder !== undefined) openPlace({}, true);
				}}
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
									!iso &&
									!readOnly && (
										<SizeField
											size={draft.config?.size}
											onChange={(size) => {
												const { size: _, ...rest } = draft.config ?? {};
												change({ config: size ? { ...rest, size } : rest });
											}}
										/>
									)
								}
							</Definition>
						),
					},
					custom &&
						!iso && {
							label: "Snapshots",
							content: (
								<VolumeSnapshots
									listUrl={sub("snapshots")}
									volumeUrl={url}
									volume={name}
								/>
							),
						},
					custom &&
						!iso && {
							label: "Backups",
							content: <Backups url={sub("backups")} owner={name} volume />,
						},
					custom &&
						!readOnly &&
						content === "filesystem" && {
							label: "Files",
							content: files,
						},
					!readOnly &&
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
			{transfer && (
				<TransferDrawer
					volume={volume}
					url={url}
					copy={transfer === "copy"}
					onClose={() => setTransfer(undefined)}
					here={() => !!page.current}
					done={moved}
				/>
			)}
		</div>
	);
}
