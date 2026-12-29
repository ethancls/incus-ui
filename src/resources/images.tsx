// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate, useT } from "@/i18n";
import { Copy } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { usePreference } from "@/layout/preferences";
import { formatBytes } from "@/monitoring/format";
import { deleteImage, type Image, readImages } from "./api.ts";
import { dateColumn, projectColumn } from "./columns.tsx";
import { ImageAliasesPage } from "./image-aliases.tsx";
import { ImageEditor } from "./image-editor.tsx";
import { ResourcePage } from "./resource-page.tsx";

type ImageTab = "images" | "aliases";

function ImagesTabs({
	tab,
	onTab,
}: {
	tab: ImageTab;
	onTab(tab: ImageTab): void;
}) {
	const t = useT();
	return (
		<nav aria-label={t("Images")} className="tabs">
			{(["images", "aliases"] as const).map((key) => (
				<button
					key={key}
					type="button"
					aria-current={tab === key ? "page" : undefined}
					className={`tab capitalize ${tab === key ? "active" : ""}`}
					onClick={() => onTab(key)}
				>
					{t(key)}
				</button>
			))}
		</nav>
	);
}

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
			image.type === "container"
				? translate("Container")
				: translate("Virtual machine"),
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
	{
		key: "cached",
		label: "Cached",
		value: (i) => (i.cached ? translate("Yes") : translate("No")),
	},
	dateColumn("Uploaded", (image) => image.uploaded_at),
];

export function ImagesPage() {
	const t = useT();
	const [tab, setTab] = usePreference<ImageTab>("images.tab", "images", [
		"images",
		"aliases",
	]);
	const tabs = <ImagesTabs tab={tab} onTab={setTab} />;
	if (tab === "aliases") return <ImageAliasesPage tabs={tabs} />;
	return (
		<ResourcePage
			title={t("Images")}
			tabs={tabs}
			read={readImages}
			columns={columns}
			rowKey={(image) => `${image.project}/${image.fingerprint}`}
			rowLabel={title}
			param="image"
			missing="This image is no longer on the server"
			itemId={(image) => image.fingerprint}
			details={(image) => [
				[
					"Fingerprint",
					<Copy mono key="fingerprint" value={image.fingerprint}>
						{image.fingerprint.slice(0, 12)}
					</Copy>,
				],
				["Type", image.type],
				["Architecture", image.architecture],
				["Size", formatBytes(image.size)],
				["Project", image.project],
				["Cached", image.cached ? t("Yes") : t("No")],
			]}
			full
			creates="image"
			remove={deleteImage}
			editor={(image, { refresh }) => (
				<ImageEditor image={image} refresh={refresh} />
			)}
		/>
	);
}
