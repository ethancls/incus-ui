// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { scopedKey } from "../resources/columns.tsx";
import { create, path } from "./api.ts";
import { Choices } from "./choices.tsx";
import { compact, gibibytes, useLead, usePools } from "./common.ts";
import {
	Choose,
	Field,
	Form,
	Identity,
	NameInput,
	NumberInput,
	Section,
	useProject,
} from "./form.tsx";
import { useCreatePresets } from "./store.ts";

export function VolumeForm() {
	const t = useT();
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
			name={name}
			summary={[
				["Content", content === "block" ? t("Block") : t("Filesystem")],
				["Storage pool", pool],
				["Size", size ? t("{size} GiB", { size }) : t("Default")],
				["Project", project],
			]}
			submit={async (report) => {
				await create(
					path(["storage-pools", pool, "volumes"], { project }),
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
			<Identity
				beside={projectField}
				description={description}
				onDescription={setDescription}
			>
				<Field label={t("Name")}>
					<NameInput
						pattern="[^\/\s]+"
						data-hint={t("No spaces or slashes")}
						value={name}
						onChange={(event) => setName(event.target.value)}
					/>
				</Field>
			</Identity>
			<Section title="Storage">
				<Choices
					label={t("Content")}
					span={2}
					value={content}
					onChange={setContent}
					options={[
						{ key: "filesystem", label: "Filesystem" },
						{ key: "block", label: "Block" },
					]}
				/>
				<Choose
					label={t("Storage pool")}
					value={pool}
					onChange={setPool}
					options={pools?.map((item) => item.name)}
				/>
				<Field label={t("Size (GiB)")}>
					<NumberInput
						decimal
						placeholder={t("Default")}
						value={size}
						onValue={setSize}
					/>
				</Field>
			</Section>
		</Form>
	);
}
