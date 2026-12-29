// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { scopedKey } from "../resources/columns.tsx";
import { create, path } from "./api.ts";
import { Choices } from "./choices.tsx";
import { compact, gibibytes, useLead, usePools } from "./common.ts";
import {
	Advanced,
	Choose,
	Field,
	Form,
	Input,
	NumberInput,
	useProject,
} from "./form.tsx";
import { useCreatePresets } from "./store.ts";

export function VolumeForm() {
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [name, setName] = useState("");
	const [content, setContent] = useState<"filesystem" | "block">("filesystem");
	const [size, setSize] = useState("");
	const [description, setDescription] = useState("");
	const presetPool = useCreatePresets()?.pool;
	const [chosen, setPool] = useState(presetPool ?? "");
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
					required
					pattern="[^\/\s]+"
					data-hint="No spaces or slashes"
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field>
			<Choose
				label="Storage pool"
				value={pool}
				onChange={setPool}
				options={pools?.map((item) => item.name)}
			/>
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
				<NumberInput
					decimal
					placeholder="Default"
					value={size}
					onValue={setSize}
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
