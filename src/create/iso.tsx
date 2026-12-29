// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { scopedKey } from "../resources/columns.tsx";
import { path, upload } from "./api.ts";
import { useLead, usePools } from "./common.ts";
import { Field, Form, Input, Select, useProject } from "./form.tsx";

const VOLUME_NAME = "[a-zA-Z0-9._+\\-]+";

export function IsoForm() {
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [file, setFile] = useState<File>();
	const [name, setName] = useState("");
	const [chosen, setPool] = useState("");
	const pools = usePools().data;
	const pool = chosen || (pools?.[0]?.name ?? "");

	return (
		<Form
			action="Upload ISO"
			submit={async (report, signal) => {
				if (!file) throw new Error("Choose a file.");
				await upload(
					path(["storage-pools", pool, "volumes", "custom"], { project }),
					file,
					{
						"Content-Type": "application/octet-stream",
						"X-Incus-name": name,
						"X-Incus-type": "iso",
					},
					report,
					signal,
				);
				return () =>
					lead(project, "storage/isos", {
						item: scopedKey({ project, pool, type: "custom", name }),
					});
			}}
		>
			<Field label="ISO file">
				<Input
					type="file"
					accept=".iso"
					required
					onChange={(event) => {
						const next = event.target.files?.[0];
						setFile(next);
						if (next && !name)
							setName(
								next.name.replace(/\.iso$/i, "").replace(/[^\w.+-]+/g, "-"),
							);
					}}
				/>
			</Field>
			<Field label="Name">
				<Input
					required
					pattern={VOLUME_NAME}
					title="Letters, digits, dots, hyphens and underscores"
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field>
			<Field label="Storage pool">
				<Select required value={pool} onChange={(e) => setPool(e.target.value)}>
					{pools?.map((item) => (
						<option key={item.name}>{item.name}</option>
					))}
				</Select>
			</Field>
			{projectField}
		</Form>
	);
}
