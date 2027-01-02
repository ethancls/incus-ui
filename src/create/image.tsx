// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Checkbox } from "@/layout/controls";
import { ALIAS_LENGTH, finishAlias, typeAlias } from "@/resources/alias-name";
import { create, path, upload } from "./api.ts";
import { Choices } from "./choices.tsx";
import { useLead } from "./common.ts";
import { Advanced, Field, FileDrop, Form, Input, useProject } from "./form.tsx";
import {
	ImagePicker,
	remoteOptions,
	useRemoteImages,
} from "./image-picker.tsx";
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
	const url = path(["images"], { project });

	return (
		<Form
			name={
				name ||
				(source === "copy"
					? options?.find((item) => item.id === image)?.name
					: file?.name) ||
				t("Image")
			}
			work={source === "copy" ? "download" : "import"}
			action={source === "copy" ? t("Copy image") : t("Upload image")}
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
			<Choices
				label={t("Source")}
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
						value={type}
						onChange={(next) => {
							setType(next);
							setImage("");
						}}
						options={[
							{ key: "container", label: "Container" },
							{ key: "virtual-machine", label: t("Virtual machine") },
						]}
					/>
					<ImagePicker
						options={options}
						remote
						error={remote.error}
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
			<Field label={t("Alias")}>
				<Input
					value={alias}
					maxLength={ALIAS_LENGTH}
					onChange={(e) => setAlias(typeAlias(e.target))}
				/>
			</Field>
			{projectField}
			<Advanced>
				{source === "copy" && (
					<div>
						<Checkbox
							label={t("Update automatically")}
							checked={autoUpdate}
							onChange={setAutoUpdate}
						/>
					</div>
				)}
				<Checkbox label={t("Public")} checked={open} onChange={setOpen} />
			</Advanced>
		</Form>
	);
}
