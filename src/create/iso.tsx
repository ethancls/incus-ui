// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useT } from "@/i18n";
import { formatBytes } from "@/monitoring/format";
import { scopedKey } from "../resources/columns.tsx";
import { path, upload } from "./api.ts";
import { useLead, usePools } from "./common.ts";
import {
	Choose,
	Field,
	FileDrop,
	Form,
	Input,
	Section,
	useProject,
} from "./form.tsx";
import { useCreatePresets } from "./store.ts";

const VOLUME_NAME = "[a-zA-Z0-9._+\\-]+";

export function IsoForm() {
	const t = useT();
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [file, setFile] = useState<File>();
	const [name, setName] = useState("");
	const presets = useCreatePresets();
	const presetPool = presets?.pool;
	const navigate = useNavigate();
	const [chosen, setPool] = useState(presetPool ?? "");
	const pools = usePools().data;
	const pool = chosen || (pools?.[0]?.name ?? "");

	return (
		<Form
			name={name}
			summary={[
				["File", file?.name],
				["Size", file && formatBytes(file.size)],
				["Storage pool", pool],
				["Project", project],
			]}
			work="import"
			action="Upload"
			submit={async (report, signal) => {
				if (!file) throw new Error(t("Choose a file."));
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
				return (away) => {
					if (!away && presets?.from === "instance") {
						void navigate({
							to: "/new/$kind",
							params: { kind: "instance" },
							search: {
								source: "iso",
								iso: `${pool}/${name}`,
								project,
							},
							replace: true,
						});
						return;
					}
					lead(project, "storage/isos", {
						item: scopedKey({ project, pool, type: "custom", name }),
					});
				};
			}}
		>
			<Section title="File">
				<FileDrop
					label={t("ISO file")}
					accept=".iso"
					file={file}
					onFile={(next) => {
						setFile(next);
						if (!name)
							setName(
								next.name.replace(/\.iso$/i, "").replace(/[^\w.+-]+/g, "-"),
							);
					}}
				/>
			</Section>
			<Section title="Identity">
				<Field label={t("Name")} span={2}>
					<Input
						required
						pattern={VOLUME_NAME}
						data-hint={t("Letters, digits, dots, hyphens and underscores")}
						value={name}
						onChange={(event) => setName(event.target.value)}
					/>
				</Field>
				<Choose
					label={t("Storage pool")}
					span={projectField ? undefined : 2}
					value={pool}
					onChange={setPool}
					options={pools?.map((item) => item.name)}
				/>
				{projectField}
			</Section>
		</Form>
	);
}
