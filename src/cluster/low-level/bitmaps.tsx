// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import {
	type InstanceDetail,
	instancePath,
	json,
	list,
	run,
} from "@/instance/api";
import { Failure, IconAction, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import {
	Checkbox,
	ConfirmDialog,
	Drawer,
	Glyph,
	Select,
} from "@/layout/controls";
import { DeleteIcon } from "@/layout/icons";
import { request } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import { Empty } from "@/monitoring/panels";
import { segment } from "../api.ts";

interface Bitmap {
	name: string;
	/** Dirty bytes. */
	count: number;
	granularity: number;
	persistent: boolean;
	recording: boolean;
	busy: boolean;
	inconsistent: boolean;
}

export type VolumeId = {
	pool: string;
	type: string;
	name: string;
	project: string;
	/** The cluster member that holds the volume. */
	location?: string;
};

const volumeBitmaps = (volume: VolumeId, rest = "") => {
	const query = new URLSearchParams({ project: volume.project });
	if (volume.location && volume.location !== "none")
		query.set("target", volume.location);
	if (rest === "") query.set("recursion", "1");
	return `/1.0/storage-pools/${segment(volume.pool)}/volumes/${volume.type}/${segment(volume.name)}/bitmaps${rest === "" ? "" : `/${segment(rest)}`}?${query}`;
};

const granularities = [
	{ value: "", label: "Default size" },
	{ value: "65536", label: "64 KiB" },
	{ value: "262144", label: "256 KiB" },
	{ value: "1048576", label: "1 MiB" },
];

function BitmapFacts({ url }: { url: string }) {
	const t = useT();
	const { data, error } = useLoad(url, async (signal) => {
		const { metadata } = await request<Bitmap>(url, { signal });
		return metadata;
	});
	if (error) return <Failure>{error}</Failure>;
	if (!data) return <Lines />;
	const fields = [
		["Name", data.name],
		["Dirty", formatBytes(data.count) || "0 B"],
		["Granularity", formatBytes(data.granularity) || t("None")],
		["Recording", data.recording ? t("Yes") : t("No")],
		["Persistent", data.persistent ? t("Yes") : t("No")],
		["Busy", data.busy ? t("Yes") : t("No")],
		["Inconsistent", data.inconsistent ? t("Yes") : t("No")],
	] as const;
	return (
		<dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
			{fields.map(([label, value]) => (
				<div key={label} className="min-w-0">
					<dt className="text-[13px] text-muted-foreground">{t(label)}</dt>
					<dd className="mt-1 break-words">{value}</dd>
				</div>
			))}
		</dl>
	);
}

/** One line in place, so it also fits inside the volume panel. */
function NewBitmap({
	url,
	onDone,
	onError,
}: {
	url: string;
	onDone(): void;
	onError(message?: string): void;
}) {
	const t = useT();
	const [name, setName] = useState("");
	const [granularity, setGranularity] = useState("");
	const [persistent, setPersistent] = useState(true);
	return (
		<form
			className="flex flex-wrap items-center gap-2"
			onSubmit={(event) => {
				event.preventDefault();
				onError(undefined);
				run(
					url,
					json("POST", {
						name,
						persistent,
						...(granularity && { granularity: Number(granularity) }),
					}),
				).then(
					() => {
						setName("");
						onDone();
					},
					(cause: Error) => onError(cause.message),
				);
			}}
		>
			<input
				required
				aria-label={t("Bitmap name")}
				placeholder={t("New bitmap name")}
				value={name}
				onChange={(event) => setName(event.target.value)}
				className="input w-48!"
			/>
			{name && (
				<>
					<Select
						label={t("Granularity")}
						value={granularity}
						onChange={setGranularity}
						options={granularities}
						className="w-36!"
					/>
					<Checkbox
						label={t("Persistent")}
						checked={persistent}
						onChange={setPersistent}
					/>
					<button type="submit" className="control primary">
						{t("Add")}
					</button>
				</>
			)}
		</form>
	);
}

/** The bitmaps of one block volume. `createUrl` adds to every disk of an instance instead. */
export function VolumeBitmaps({
	createUrl,
	...volume
}: VolumeId & { createUrl?: string }) {
	const t = useT();
	const url = volumeBitmaps(volume);
	const { data, error, refresh } = useLoad(url, (signal) =>
		list<Bitmap>(url, signal),
	);
	const [failure, setFailure] = useState<string>();
	const [opened, setOpened] = useState<string>();
	const [removing, setRemoving] = useState<Bitmap>();
	return (
		<div className="space-y-3 text-sm">
			{(error || failure) && <Failure>{failure ?? error}</Failure>}
			{!data && !error && <Lines />}
			{!!data?.length && (
				<ul className="striped">
					{data.map((bitmap) => (
						<li
							key={bitmap.name}
							className="flex min-h-12 items-center gap-3 rounded-lg px-3"
						>
							<button
								type="button"
								className="item-link min-w-0 break-all text-left"
								onClick={() => setOpened(bitmap.name)}
							>
								{bitmap.name}
								<Glyph name="open" />
							</button>
							<span className="text-muted-foreground">
								{[
									t("{value} dirty", {
										value: formatBytes(bitmap.count) || "0 B",
									}),
									bitmap.recording ? t("recording") : t("paused"),
									bitmap.persistent && t("persistent"),
									bitmap.busy && t("busy"),
									bitmap.inconsistent && t("inconsistent"),
								]
									.filter(Boolean)
									.join(", ")}
							</span>
							<span className="ml-auto">
								<IconAction
									label={t("Delete {name}", { name: bitmap.name })}
									icon={DeleteIcon}
									danger
									onClick={() => setRemoving(bitmap)}
								/>
							</span>
						</li>
					))}
				</ul>
			)}
			{data?.length === 0 && <Empty>{t("No bitmap yet")}</Empty>}
			<NewBitmap
				url={createUrl ?? url.replace("&recursion=1", "")}
				onDone={refresh}
				onError={setFailure}
			/>
			{opened && (
				<Drawer title={opened} open onClose={() => setOpened(undefined)}>
					<BitmapFacts url={volumeBitmaps(volume, opened)} />
				</Drawer>
			)}
			{removing && (
				<ConfirmDialog
					title={t("Delete {name}?", { name: removing.name })}
					submit={t("Delete")}
					onClose={() => setRemoving(undefined)}
					onConfirm={async () => {
						await run(volumeBitmaps(volume, removing.name), {
							method: "DELETE",
						});
						refresh();
					}}
				>
					<p className="text-muted-foreground">{t("This cannot be undone.")}</p>
				</ConfirmDialog>
			)}
		</div>
	);
}

/** Incus lists bitmaps per volume, and an instance's root disk is the volume of its name. */
export function Bitmaps({ instance }: { instance: InstanceDetail }) {
	const t = useT();
	const pool = Object.values(instance.expanded_devices ?? {}).find(
		(device) => device.type === "disk" && device.path === "/",
	)?.pool;
	if (!pool) return null;
	if (instance.status !== "Running")
		return (
			<p className="text-sm text-muted-foreground">
				{t("Start the instance to manage its bitmaps.")}
			</p>
		);
	return (
		<VolumeBitmaps
			pool={pool}
			type="virtual-machine"
			name={instance.name}
			project={instance.project}
			location={instance.location}
			createUrl={instancePath(instance, "/bitmaps")}
		/>
	);
}
