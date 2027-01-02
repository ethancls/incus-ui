// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Checkbox } from "@/layout/controls";
import { formatBytes } from "@/monitoring/format";
import { ALIAS_LENGTH, finishAlias, typeAlias } from "@/resources/alias-name";
import { create, path, upload } from "./api.ts";
import { Choices } from "./choices.tsx";
import { useLead } from "./common.ts";
import {
	Checks,
	Field,
	FileDrop,
	Form,
	Input,
	Section,
	useProject,
} from "./form.tsx";
import {
	describeImage,
	ImagePicker,
	remoteOptions,
	useRemoteImages,
} from "./image-picker.tsx";
import { OsLogo } from "./os-logo.tsx";
import { IMAGE_SERVER, type InstanceType } from "./remote-images.ts";
import { useEnvironment } from "./server.ts";

const ascii = (name: string) => name.replace(/[^\x20-\x7e]/g, "_");

export function ImageForm() {
	const t = useT();
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [source, setSource] = useState<"copy" | "file">("copy");
	const [type, setType] = useState<InstanceType>("container");
	const [image, setImage] = useState("");
	const [file, setFile] = useState<File>();
	const [rootfs, setRootfs] = useState<File>();
	const [alias, setAlias] = useState("");
	const name = finishAlias(alias);
	const [autoUpdate, setAutoUpdate] = useState(true);
	const [open, setOpen] = useState(false);
	const environment = useEnvironment();
	const remote = useRemoteImages(environment?.architectures?.[0]);
	const options = remoteOptions(remote.data, type);
	const picked = options?.find((item) => item.id === image);
	const about = describeImage(picked);
	const url = path(["images"], { project });

	return (
		<Form
			name={
				name || (source === "copy" ? picked?.name : file?.name) || t("Image")
			}
			logo={
				source === "copy" &&
				picked && <OsLogo os={picked.os} className="size-6" />
			}
			summary={
				source === "copy"
					? [
							[
								"Type",
								type === "container" ? t("Container") : t("Virtual machine"),
							],
							["Image", about.name],
							["Variant", about.variant],
							["Project", project],
						]
					: [
							["File", file?.name],
							["Size", file && formatBytes(file.size)],
							["Project", project],
						]
			}
			work={source === "copy" ? "download" : "import"}
			action={source === "copy" ? t("Copy image") : t("Upload")}
			submit={async (report, signal) => {
				let result: Record<string, unknown>;
				if (source === "copy") {
					if (!options?.some((item) => item.id === image))
						throw new Error(t("Choose an image."));
					result = await create(
						url,
						{
							auto_update: autoUpdate,
							public: open,
							aliases: name ? [{ name }] : [],
							source: {
								type: "image",
								mode: "pull",
								protocol: "simplestreams",
								server: IMAGE_SERVER,
								alias: image,
								image_type: type,
							},
						},
						report,
					);
				} else {
					if (!file) throw new Error(t("Choose a file."));
					const headers: Record<string, string> = {
						...(name && {
							"X-Incus-aliases": new URLSearchParams({
								alias: name,
							}).toString(),
						}),
						...(open && { "X-Incus-public": "true" }),
					};
					let body: Blob | FormData = file;
					if (rootfs) {
						body = new FormData();
						body.append("metadata", file);
						body.append(
							/\.(qcow2|img)$/i.test(rootfs.name) ? "rootfs.img" : "rootfs",
							rootfs,
						);
					} else {
						headers["Content-Type"] = "application/octet-stream";
						headers["X-Incus-filename"] = ascii(file.name);
					}
					result = await upload(url, body, headers, report, signal);
				}
				return () =>
					lead(project, "images", {
						...(typeof result.fingerprint === "string" && {
							image: result.fingerprint,
						}),
					});
			}}
		>
			<Section title="Identity">
				<Field label={t("Alias")}>
					<Input
						value={alias}
						maxLength={ALIAS_LENGTH}
						onChange={(e) => setAlias(typeAlias(e.target))}
					/>
				</Field>
				{projectField}
				<Checks span={projectField ? 2 : 3}>
					{source === "copy" && (
						<Checkbox
							label={t("Update automatically")}
							checked={autoUpdate}
							onChange={setAutoUpdate}
						/>
					)}
					<Checkbox label={t("Public")} checked={open} onChange={setOpen} />
				</Checks>
			</Section>
			<Section title="Image">
				<Choices
					label={t("Source")}
					span="half"
					value={source}
					onChange={setSource}
					options={[
						{ key: "copy", label: t("Public images") },
						{ key: "file", label: "Upload" },
					]}
				/>
				{source === "copy" ? (
					<>
						<Choices
							label={t("Type")}
							span="half"
							value={type}
							onChange={setType}
							options={[
								{ key: "container", label: "Container" },
								{ key: "virtual-machine", label: t("Virtual machine") },
							]}
						/>
						<ImagePicker
							options={options}
							error={remote.error}
							onRetry={remote.retry}
							value={image}
							onChange={setImage}
						/>
					</>
				) : (
					<>
						<FileDrop
							label={t("Image or metadata tarball")}
							file={file}
							onFile={setFile}
						/>
						<FileDrop
							label={t("Root filesystem, for split images")}
							file={rootfs}
							onFile={setRootfs}
						/>
					</>
				)}
			</Section>
		</Form>
	);
}
