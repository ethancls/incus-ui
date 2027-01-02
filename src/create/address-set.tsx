// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { create, path } from "./api.ts";
import { useLead } from "./common.ts";
import {
	Field,
	Form,
	Identity,
	NameInput,
	Section,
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

	const addresses = chosen
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);

	return (
		<Form
			name={name}
			summary={[
				["Addresses", String(addresses.length)],
				["Project", project],
			]}
			submit={async (report) => {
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
			<Section title="Addresses">
				<Field label={t("One address or CIDR per line")} span="full">
					<TextArea
						rows={6}
						placeholder={"192.0.2.10\n198.51.100.0/24\n2001:db8::/32"}
						value={chosen}
						onChange={(event) => setAddresses(event.target.value)}
					/>
				</Field>
			</Section>
		</Form>
	);
}
