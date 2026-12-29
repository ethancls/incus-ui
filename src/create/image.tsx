// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { create, path, upload } from "./api.ts";
import { Choices } from "./choices.tsx";
import { useLead } from "./common.ts";
import { Advanced, Check, Field, Form, Input, useProject } from "./form.tsx";
import {
	ImagePicker,
	remoteOptions,
	useRemoteImages,
} from "./image-picker.tsx";
import { IMAGE_SERVER, type InstanceType } from "./remote-images.ts";
import { useEnvironment } from "./server.ts";

const ascii = (name: string) => name.replace(/[^\x20-\x7e]/g, "_");

export function ImageForm() {
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [source, setSource] = useState<"copy" | "file">("copy");
	const [type, setType] = useState<InstanceType>("container");
	const [image, setImage] = useState("");
	const [file, setFile] = useState<File>();
	const [rootfs, setRootfs] = useState<File>();
	const [alias, setAlias] = useState("");
	const [autoUpdate, setAutoUpdate] = useState(true);
	const [open, setOpen] = useState(false);
	const environment = useEnvironment();
	const remote = useRemoteImages(environment?.architectures?.[0]);
	const options = remoteOptions(remote.data, type);
	const url = path(["images"], { project });

	return (
		<Form
			action={source === "copy" ? "Copy image" : "Upload image"}
			submit={async (report, signal) => {
				let result: Record<string, unknown>;
				if (source === "copy") {
					if (!options?.some((item) => item.id === image))
						throw new Error("Choose an image.");
					result = await create(
						url,
						{
							auto_update: autoUpdate,
							public: open,
							aliases: alias ? [{ name: alias }] : [],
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
					if (!file) throw new Error("Choose a file.");
					const headers: Record<string, string> = {
						...(alias && {
							"X-Incus-aliases": new URLSearchParams({ alias }).toString(),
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
				label="Source"
				value={source}
				onChange={setSource}
				options={[
					{ key: "copy", label: "Public images" },
					{ key: "file", label: "Upload" },
				]}
			/>
			{source === "copy" ? (
				<>
					<Choices
						label="Type"
						value={type}
						onChange={(next) => {
							setType(next);
							setImage("");
						}}
						options={[
							{ key: "container", label: "Container" },
							{ key: "virtual-machine", label: "Virtual machine" },
						]}
					/>
					<ImagePicker
						options={options}
						error={remote.error}
						value={image}
						onChange={setImage}
					/>
				</>
			) : (
				<>
					<Field label="Image or metadata tarball">
						<Input
							type="file"
							required
							onChange={(event) => setFile(event.target.files?.[0])}
						/>
					</Field>
					<Field label="Root filesystem, for split images">
						<Input
							type="file"
							onChange={(event) => setRootfs(event.target.files?.[0])}
						/>
					</Field>
				</>
			)}
			<Field label="Alias">
				<Input value={alias} onChange={(e) => setAlias(e.target.value)} />
			</Field>
			{projectField}
			<Advanced>
				{source === "copy" && (
					<Check
						label="Update automatically"
						checked={autoUpdate}
						onChange={(event) => setAutoUpdate(event.target.checked)}
					/>
				)}
				<Check
					label="Public"
					checked={open}
					onChange={(event) => setOpen(event.target.checked)}
				/>
			</Advanced>
		</Form>
	);
}
