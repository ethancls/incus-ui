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
import { DeleteIcon } from "@/layout/icons";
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
				aria-label="Bitmap name"
				placeholder="New bitmap name"
				value={name}
				onChange={(event) => setName(event.target.value)}
				className="input w-48!"
			/>
			{name && (
				<>
					<Select
						label="Granularity"
						value={granularity}
						onChange={setGranularity}
						options={granularities}
						className="w-36!"
					/>
					<Checkbox
						label="Persistent"
						checked={persistent}
						onChange={setPersistent}
					/>
					<button type="submit" className="control primary">
						Add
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
	const url = volumeBitmaps(volume);
	const { data, error, refresh } = useLoad(url, (signal) =>
		list<Bitmap>(url, signal),
	);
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
			{data?.length === 0 && <Empty>No bitmap yet</Empty>}
			<NewBitmap
				url={createUrl ?? url.replace("&recursion=1", "")}
				onDone={refresh}
				onError={setFailure}
			/>
		</div>
	);
}

/** Incus lists bitmaps per volume, and an instance's root disk is the volume of its name. */
export function Bitmaps({ instance }: { instance: InstanceDetail }) {
	const pool = Object.values(instance.expanded_devices ?? {}).find(
		(device) => device.type === "disk" && device.path === "/",
	)?.pool;
	if (!pool) return null;
	if (instance.status !== "Running")
		return (
			<p className="text-sm text-muted-foreground">
				Start the instance to manage its bitmaps.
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
