// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Checkbox, Info } from "@/layout/controls";
import { useProjectScope } from "../../shared/state/src/index.ts";
import { create, path } from "./api.ts";
import { useLead } from "./common.ts";
import { Checks, Field, Form, Identity, NameInput, Section } from "./form.tsx";

const features = [
	["features.images", "Own images", true],
	["features.profiles", "Own profiles", true],
	["features.storage.volumes", "Own storage volumes", true],
	["features.storage.buckets", "Own storage buckets", true],
	["features.networks", "Own networks", false],
] as const;

export function ProjectForm() {
	const t = useT();
	const lead = useLead();
	const { scope, setScope } = useProjectScope();
	const [name, setName] = useState("");
	const [description, setDescription] = useState("");
	const [config, setConfig] = useState<Record<string, boolean>>(() =>
		Object.fromEntries(features.map(([key, , on]) => [key, on])),
	);

	return (
		<Form
			name={name}
			summary={features.map(([key, label]) => [
				label,
				config[key] ? t("Yes") : t("No"),
			])}
			submit={async (report) => {
				await create(
					path(["projects"]),
					{
						name,
						description,
						config: Object.fromEntries(
							Object.entries(config).map(([key, on]) => [key, String(on)]),
						),
					},
					report,
				);
				return () => {
					setScope({ project: name, target: scope.target });
					lead(undefined, "instances");
				};
			}}
		>
			<Identity description={description} onDescription={setDescription}>
				<Field label={t("Name")}>
					<NameInput
						pattern="[a-zA-Z0-9\-]+"
						data-hint={t("Letters, digits and hyphens")}
						maxLength={63}
						value={name}
						onChange={(event) => setName(event.target.value)}
					/>
				</Field>
			</Identity>
			<Section
				title="Separate from the default project"
				info={
					<Info about="project features" page="reference/projects/">
						{t(
							"Each option gives the project its own set of that kind of object, instead of sharing the default project's.",
						)}
					</Info>
				}
			>
				<div className="form-grid gap-y-0!" data-span="full">
					{features.map(([key, label]) => (
						<Checks key={key}>
							<Checkbox
								label={label}
								checked={config[key]}
								onChange={(checked) =>
									setConfig((current) => ({ ...current, [key]: checked }))
								}
							/>
						</Checks>
					))}
				</div>
			</Section>
		</Form>
	);
}
