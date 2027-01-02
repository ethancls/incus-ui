// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { create, path } from "./api.ts";
import { useLead } from "./common.ts";
import { Choose, Field, Form, Identity, NameInput } from "./form.tsx";

export function IntegrationForm() {
	const t = useT();
	const lead = useLead();
	const [name, setName] = useState("");
	const [type, setType] = useState("ovn");
	const [description, setDescription] = useState("");

	return (
		<Form
			name={name}
			summary={[["Type", type]]}
			submit={async (report) => {
				await create(
					path(["network-integrations"]),
					{ name, type, description, config: {} },
					report,
				);
				return () => lead(undefined, "networks/integrations", { item: name });
			}}
		>
			<Identity
				beside={
					<Choose
						label={t("Type")}
						value={type}
						onChange={setType}
						options={["ovn"]}
					/>
				}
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
