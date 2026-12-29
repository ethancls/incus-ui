// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { Checkbox, Info } from "@/layout/controls";
import { useProjectScope } from "../../shared/state/src/index.ts";
import { create, path } from "./api.ts";
import { useLead } from "./common.ts";
import { Advanced, Field, Form, Input } from "./form.tsx";

const features = [
	["features.images", "Own images", true],
	["features.profiles", "Own profiles", true],
	["features.storage.volumes", "Own storage volumes", true],
	["features.storage.buckets", "Own storage buckets", true],
	["features.networks", "Own networks", false],
] as const;

export function ProjectForm() {
	const lead = useLead();
	const { scope, setScope } = useProjectScope();
	const [name, setName] = useState("");
	const [description, setDescription] = useState("");
	const [config, setConfig] = useState<Record<string, boolean>>(() =>
		Object.fromEntries(features.map(([key, , on]) => [key, on])),
	);

	return (
		<Form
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
			<Field label="Name">
				<Input
					autoFocus
					required
					pattern="[a-zA-Z0-9\-]+"
					data-hint="Letters, digits and hyphens"
					maxLength={63}
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field>
			<Field label="Description">
				<Input
					value={description}
					onChange={(event) => setDescription(event.target.value)}
				/>
			</Field>
			<Advanced>
				<div className="space-y-3">
					<div className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
						Separate from the default project
						<Info about="project features" page="reference/projects/">
							Each option gives the project its own set of that kind of object,
							instead of sharing the default project's.
						</Info>
					</div>
					{features.map(([key, label]) => (
						<div key={key}>
							<Checkbox
								label={label}
								checked={config[key]}
								onChange={(checked) =>
									setConfig((current) => ({ ...current, [key]: checked }))
								}
							/>
						</div>
					))}
				</div>
			</Advanced>
		</Form>
	);
}
