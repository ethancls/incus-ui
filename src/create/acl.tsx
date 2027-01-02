// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { create, path } from "./api.ts";
import { useLead } from "./common.ts";
import { Field, Form, Identity, NameInput, useProject } from "./form.tsx";

export function AclForm() {
	const t = useT();
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [name, setName] = useState("");
	const [description, setDescription] = useState("");

	return (
		<Form
			name={name}
			summary={[["Project", project]]}
			submit={async (report) => {
				await create(
					path(["network-acls"], { project }),
					{ name, description, ingress: [], egress: [] },
					report,
				);
				return () =>
					lead(project, "networks/acls", { item: `${project}/${name}` });
			}}
		>
			<Identity
				beside={projectField}
				description={description}
				onDescription={setDescription}
			>
				<Field label={t("Name")}>
					<NameInput
						maxLength={63}
						pattern="[a-zA-Z][a-zA-Z0-9_.\-]*"
						data-hint={t(
							"Letters, digits, dots, hyphens and underscores, starting with a letter",
						)}
						value={name}
						onChange={(event) => setName(event.target.value)}
					/>
				</Field>
			</Identity>
		</Form>
	);
}
