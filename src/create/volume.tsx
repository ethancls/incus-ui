// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { scopedKey } from "../resources/columns.tsx";
import { create, path } from "./api.ts";
import { Choices } from "./choices.tsx";
import { compact, gibibytes, useLead, usePools } from "./common.ts";
import { Advanced, Field, Form, Input, Select, useProject } from "./form.tsx";

export function VolumeForm() {
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [name, setName] = useState("");
	const [content, setContent] = useState<"filesystem" | "block">("filesystem");
	const [size, setSize] = useState("");
	const [description, setDescription] = useState("");
	const [chosen, setPool] = useState("");
	const pools = usePools().data;
	const pool = chosen || (pools?.[0]?.name ?? "");

	return (
		<Form
			submit={async (report) => {
				await create(
					path(["storage-pools", pool, "volumes", "custom"], { project }),
					{
						name,
						type: "custom",
						content_type: content,
						description,
						config: compact({ size: gibibytes(size) }),
					},
					report,
				);
				return () =>
					lead(project, "storage/volumes", {
						item: scopedKey({ project, pool, type: "custom", name }),
					});
			}}
		>
			<Field label="Name">
				<Input
					autoFocus
					required
					pattern="[^\/\s]+"
					title="No spaces or slashes"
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
			<Choices
				label="Content"
				value={content}
				onChange={setContent}
				options={[
					{ key: "filesystem", label: "Filesystem" },
					{ key: "block", label: "Block" },
				]}
			/>
			<Field label="Size (GiB)">
				<Input
					type="number"
					min={0.125}
					step="any"
					placeholder="Default"
					value={size}
					onChange={(event) => setSize(event.target.value)}
				/>
			</Field>
			{projectField}
			<Advanced>
				<Field label="Description">
					<Input
						value={description}
						onChange={(event) => setDescription(event.target.value)}
					/>
				</Field>
			</Advanced>
		</Form>
	);
}
