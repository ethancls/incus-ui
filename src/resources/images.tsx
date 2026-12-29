// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { Column } from "@/layout/data-table";
import { formatBytes } from "@/monitoring/format";
import { deleteImage, type Image, readImages } from "./api.ts";
import { dateColumn, projectColumn } from "./columns.tsx";
import { configFields } from "./details.tsx";
import { ImageEditor } from "./image-editor.tsx";
import { ResourcePage } from "./resource-page.tsx";

const title = (image: Image) =>
	image.properties?.description ||
	image.aliases?.[0]?.name ||
	image.fingerprint.slice(0, 12);

const aliases = (image: Image) =>
	image.aliases?.map(({ name }) => name).join(", ") || undefined;

const columns: Column<Image>[] = [
	{ key: "description", label: "Description", value: title },
	{
		key: "type",
		label: "Type",
		value: (image) =>
			image.type === "container" ? "Container" : "Virtual machine",
	},
	{ key: "architecture", label: "Architecture", value: (i) => i.architecture },
	{
		key: "size",
		label: "Size",
		value: (image) => image.size,
		cell: (image) => formatBytes(image.size),
		align: "right",
	},
	{ key: "aliases", label: "Aliases", value: aliases },
	projectColumn(),
	{ key: "cached", label: "Cached", value: (i) => (i.cached ? "Yes" : "No") },
	dateColumn("Uploaded", (image) => image.uploaded_at),
];

export function ImagesPage() {
	return (
		<ResourcePage
			title="Images"
			read={readImages}
			columns={columns}
			rowKey={(image) => `${image.project}/${image.fingerprint}`}
			rowLabel={title}
			param="image"
			missing="This image is no longer on the server"
			itemId={(image) => image.fingerprint}
			details={(image) => [
				["Fingerprint", image.fingerprint],
				["Type", image.type],
				["Architecture", image.architecture],
				["Size", formatBytes(image.size)],
				["Project", image.project],
				["Aliases", aliases(image)],
				["Public", image.public ? "Yes" : "No"],
				["Auto update", image.auto_update ? "Yes" : "No"],
				...configFields(image.properties),
			]}
			remove={deleteImage}
			editor={(image, { refresh }) => (
				<ImageEditor image={image} refresh={refresh} />
			)}
		/>
	);
}
