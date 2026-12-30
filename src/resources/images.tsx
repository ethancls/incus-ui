// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useNavigate, useSearch } from "@tanstack/react-router";
import { OsLogo } from "@/create/os-logo";
import { translate, useT } from "@/i18n";
import { Copy } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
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

/** Its aliases here, or the name it has where it comes from. */
const name = (image: Image) =>
	image.aliases?.map((alias) => alias.name).join(", ") ||
	image.update_source?.alias ||
	image.properties?.name ||
	image.properties?.id ||
	image.fingerprint.slice(0, 12);

const system = ({ properties }: Image) => {
	const os = properties?.os;
	if (!os) return undefined;
	const label = os.charAt(0).toUpperCase() + os.slice(1);
	return properties.release ? `${label} ${properties.release}` : label;
};

const columns: Column<Image>[] = [
	{
		key: "name",
		label: "Name",
		value: name,
		cell: (image) => (
			<span className="block max-w-56 truncate" title={name(image)}>
				{name(image)}
			</span>
		),
	},
	{
		key: "os",
		label: "OS",
		card: "line",
		brief: system,
		value: system,
		cell: (image) =>
			system(image) ? (
				<span className="inline-flex items-center gap-2 whitespace-nowrap">
					<OsLogo os={image.properties?.os} />
					{system(image)}
				</span>
			) : (
				translate("None")
			),
	},
	{
		key: "type",
		label: "Type",
		card: "side",
		value: (image) =>
			image.type === "container"
				? translate("Container")
				: translate("Virtual machine"),
	},
	{
		key: "architecture",
		label: "Architecture",
		value: (i) => i.architecture,
		priority: 2,
	},
	{
		key: "size",
		label: "Size",
		value: (image) => image.size,
		cell: (image) => formatBytes(image.size),
		align: "right",
		card: "line",
	},
	projectColumn(),
	{
		key: "cached",
		label: "Cached",
		priority: 2,
		value: (i) => (i.cached ? translate("Yes") : translate("No")),
	},
	dateColumn("Uploaded", (image) => image.uploaded_at),
];

export function ImagesPage() {
	const t = useT();
	const params = useSearch({ strict: false }) as {
		tab?: unknown;
		image?: unknown;
	};
	const navigate = useNavigate();
	const tab: ImageTab =
		params.image !== undefined
			? "images"
			: params.tab === "aliases"
				? "aliases"
				: "images";
	const setTab = (next: ImageTab) =>
		void navigate({
			to: ".",
			search: (next === "images" ? {} : { tab: next }) as never,
		});
	const tabs = <ImagesTabs tab={tab} onTab={setTab} />;
	if (tab === "aliases") return <ImageAliasesPage tabs={tabs} />;
	return (
		<ResourcePage
			title={t("Images")}
			empty={{
				title: t("No image yet"),
				help: t("Images are the systems instances are created from."),
			}}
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
