// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useCan } from "@/auth/rights";
import { useClustered } from "@/cluster/api";
import { locationColumn } from "@/cluster/location";
import { translate, useT } from "@/i18n";
import type { Column } from "@/layout/data-table";
import { formatBytes, parseSize } from "@/monitoring/format";
import { deleteVolume, readIsos, readVolumes, type Volume } from "./api.ts";
import {
	dateColumn,
	nameColumn,
	projectColumn,
	scopedKey,
	usedColumn,
} from "./columns.tsx";
import { inUse } from "./kept.ts";
import { ResourcePage } from "./resource-page.tsx";
import { VolumeEditor } from "./volume-editor.tsx";
import { wordFor } from "./words.ts";

const pool: Column<Volume> = {
	key: "pool",
	label: "Pool",
	value: (volume) => volume.pool,
	card: "line",
};
const created = dateColumn<Volume>("Created", (volume) => volume.created_at);

const volumeColumns: Column<Volume>[] = [
	{
		...nameColumn<Volume>(),
		// Image volumes are named after a full fingerprint.
		cell: ({ type, name }) => (type === "image" ? name.slice(0, 12) : name),
	},
	{
		key: "type",
		label: "Type",
		value: (volume) => wordFor(volume.type),
		card: "side",
	},
	{
		key: "content",
		label: "Content",
		value: (v) => wordFor(v.content_type),
		priority: 2,
		card: "line",
	},
	pool,
	projectColumn(),
	created,
	usedColumn(),
];

const size = (volume: Volume) => parseSize(volume.config?.size);

const isoColumns: Column<Volume>[] = [
	nameColumn(),
	pool,
	{
		key: "size",
		label: "Size",
		value: size,
		cell: (volume) => formatBytes(size(volume)),
		align: "right",
		card: "side",
	},
	projectColumn(),
	created,
	usedColumn(),
];

/** Instance and image volumes follow their owner; snapshots are removed from their volume. */
const blocked = (volume: Volume) =>
	volume.type === "image"
		? translate("Deleted with its image")
		: volume.type !== "custom"
			? translate("Deleted with its instance")
			: volume.name.includes("/")
				? translate("Deleted from the snapshots of its volume")
				: inUse(volume.used_by);

const usedBy = (volume: Volume) => volume.used_by;

export function VolumesPage() {
	const t = useT();
	const creates = useCan()("volume.create");
	const columns = useClustered()
		? [
				...volumeColumns.slice(0, 4),
				{ ...locationColumn<Volume>(), card: "line" as const },
				...volumeColumns.slice(4),
			]
		: volumeColumns;
	return (
		<ResourcePage<Volume>
			title={t("Volumes")}
			kind="volume"
			read={readVolumes}
			filters={{
				label: "Filter by type",
				options: [
					{
						key: "custom",
						label: "Personal",
						match: (volume) => volume.type === "custom",
						empty: {
							title: t("No personal volume yet"),
							help: creates
								? t("Create one to store data on its own.")
								: undefined,
						},
					},
					{
						key: "instances",
						label: "Instances",
						match: (volume) =>
							volume.type === "container" || volume.type === "virtual-machine",
						empty: {
							title: t("No instance volume yet"),
							help: t("A volume attached to an instance appears here."),
						},
					},
					{
						key: "images",
						label: "Images",
						match: (volume) => volume.type === "image",
						empty: {
							title: t("No image volume yet"),
							help: t("Image copies kept on each member appear here."),
						},
					},
				],
			}}
			columns={columns}
			rowKey={(volume) => `${scopedKey(volume)}/${volume.location}`}
			itemId={scopedKey}
			rowLabel={(volume) => volume.name}
			details={() => []}
			usedBy={usedBy}
			creates="volume"
			full
			remove={deleteVolume}
			editor={(volume, { refresh, open }) => (
				<VolumeEditor volume={volume} refresh={refresh} open={open} />
			)}
			blocked={blocked}
		/>
	);
}

export function IsosPage() {
	const t = useT();
	return (
		<ResourcePage<Volume>
			title={t("ISOs")}
			kind="volume"
			empty={{
				title: t("No ISO image yet"),
				help: t("An ISO image installs a virtual machine."),
			}}
			read={readIsos}
			columns={isoColumns}
			rowKey={scopedKey}
			rowLabel={(volume) => volume.name}
			details={() => []}
			usedBy={usedBy}
			creates="iso"
			remove={deleteVolume}
			editor={(volume, { refresh, open }) => (
				<VolumeEditor volume={volume} refresh={refresh} open={open} />
			)}
			blocked={blocked}
		/>
	);
}
