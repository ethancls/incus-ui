// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { create, path } from "./api.ts";
import { compact, useLead } from "./common.ts";
import { Advanced, Field, Form, Input, useProject } from "./form.tsx";

export function ZoneForm() {
	const t = useT();
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [name, setName] = useState("");
	const [description, setDescription] = useState("");
	const [peerName, setPeerName] = useState("");
	const [peerAddress, setPeerAddress] = useState("");
	const [peerKey, setPeerKey] = useState("");
	const peer = peerName.trim();

	return (
		<Form
			name={name}
			submit={async (report) => {
				await create(
					path(["network-zones"], { project }),
					{
						name,
						description,
						config: compact({
							[`peers.${peer}.address`]:
								peer && peerAddress.trim() ? peerAddress.trim() : undefined,
							[`peers.${peer}.key`]:
								peer && peerKey.trim() ? peerKey.trim() : undefined,
						}),
					},
					report,
				);
				return () =>
					lead(project, "networks/zones", { item: `${project}/${name}` });
			}}
		>
			<Field label={t("Name")}>
				<Input
					required
					maxLength={253}
					pattern="[a-zA-Z0-9][a-zA-Z0-9_.\-]*"
					data-hint={t("DNS domain name, such as example.net")}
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
			{projectField}
			<Advanced>
				<Field label={t("Peer name")}>
					<Input
						value={peerName}
						onChange={(event) => setPeerName(event.target.value)}
					/>
				</Field>
				<Field label={t("Peer address")}>
					<Input
						placeholder="192.0.2.53"
						value={peerAddress}
						onChange={(event) => setPeerAddress(event.target.value)}
					/>
				</Field>
				<Field label={t("Peer TSIG key")}>
					<Input
						value={peerKey}
						onChange={(event) => setPeerKey(event.target.value)}
					/>
				</Field>
			</Advanced>
		</Form>
	);
}
