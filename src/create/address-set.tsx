// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { create, path } from "./api.ts";
import { useLead } from "./common.ts";
import {
	Field,
	Form,
	Input,
	NameInput,
	TextArea,
	useProject,
} from "./form.tsx";

export function AddressSetForm() {
	const t = useT();
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [name, setName] = useState("");
	const [description, setDescription] = useState("");
	const [chosen, setAddresses] = useState("");

	return (
		<Form
			name={name}
			submit={async (report) => {
				const addresses = chosen
					.split("\n")
					.map((line) => line.trim())
					.filter(Boolean);
				await create(
					path(["network-address-sets"], { project }),
					{ name, description, addresses },
					report,
				);
				return () =>
					lead(project, "networks/address-sets", {
						item: `${project}/${name}`,
					});
			}}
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
			<Field label={t("Description")}>
				<Input
					value={description}
					onChange={(event) => setDescription(event.target.value)}
				/>
			</Field>
			<Field label={t("Addresses")}>
				<TextArea
					rows={3}
					placeholder={t("One address or CIDR per line")}
					value={chosen}
					onChange={(event) => setAddresses(event.target.value)}
				/>
			</Field>
			{projectField}
		</Form>
	);
}
