// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import {
	type InstanceDetail,
	instancePath,
	json,
	list,
	run,
} from "@/instance/api";
import { Failure, IconAction, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { Checkbox, Select } from "@/layout/controls";
import { AddIcon, DeleteIcon } from "@/layout/icons";
import { formatBytes } from "@/monitoring/format";
import { segment } from "../api.ts";
import { FormDialog, Labelled } from "../form.tsx";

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
	{ value: "", label: "Default" },
	{ value: "65536", label: "64 KiB" },
	{ value: "262144", label: "256 KiB" },
	{ value: "1048576", label: "1 MiB" },
];

function NewBitmap({
	url,
	onClose,
	onDone,
}: {
	url: string;
	onClose(): void;
	onDone(): void;
}) {
	return (
		<FormDialog
			title="New bitmap"
			submit="Create"
			onClose={onClose}
			onSubmit={async (data) => {
				const granularity = Number(data.get("granularity"));
				await run(
					url,
					json("POST", {
						name: String(data.get("name")),
						persistent: data.has("persistent"),
						...(granularity && { granularity }),
					}),
				);
				onDone();
			}}
		>
			<Labelled label="Name">
				<input name="name" required aria-label="Name" className="input" />
			</Labelled>
			<Labelled label="Granularity">
				<Select
					label="Granularity"
					name="granularity"
					defaultValue=""
					options={granularities}
				/>
			</Labelled>
			<Checkbox name="persistent" label="Persistent" defaultChecked />
		</FormDialog>
	);
}

/** The bitmaps of one block volume. `createUrl` adds to every disk of an instance instead. */
export function VolumeBitmaps({
	createUrl,
	...volume
}: VolumeId & { createUrl?: string }) {
	const url = volumeBitmaps(volume);
	const { data, error, refresh } = useLoad(url, (signal) =>
		list<Bitmap>(url, signal),
	);
	const [adding, setAdding] = useState(false);
	const [failure, setFailure] = useState<string>();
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
							<span className="min-w-0 break-all">{bitmap.name}</span>
							<span className="text-muted-foreground">
								{[
									`${formatBytes(bitmap.count) || "0 B"} dirty`,
									bitmap.recording ? "recording" : "paused",
									bitmap.persistent && "persistent",
									bitmap.busy && "busy",
									bitmap.inconsistent && "inconsistent",
								]
									.filter(Boolean)
									.join(", ")}
							</span>
							<span className="ml-auto">
								<IconAction
									label={`Delete ${bitmap.name}`}
									icon={DeleteIcon}
									danger
									onClick={() => {
										setFailure(undefined);
										run(volumeBitmaps(volume, bitmap.name), {
											method: "DELETE",
										}).then(refresh, (cause: Error) =>
											setFailure(cause.message),
										);
									}}
								/>
							</span>
						</li>
					))}
				</ul>
			)}
			{data?.length === 0 && (
				<p className="text-muted-foreground">No bitmap yet</p>
			)}
			<button type="button" className="control" onClick={() => setAdding(true)}>
				<AddIcon className="size-4" />
				New bitmap
			</button>
			{adding && (
				<NewBitmap
					url={createUrl ?? url.replace("&recursion=1", "")}
					onClose={() => setAdding(false)}
					onDone={refresh}
				/>
			)}
		</div>
	);
}

/** Incus lists bitmaps per volume, and an instance's root disk is the volume of its name. */
export function Bitmaps({ instance }: { instance: InstanceDetail }) {
	const pool = Object.values(instance.expanded_devices ?? {}).find(
		(device) => device.type === "disk" && device.path === "/",
	)?.pool;
	if (!pool) return null;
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
