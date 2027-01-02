// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Info } from "@/layout/controls";
import { scopedKey } from "../resources/columns.tsx";
import { create, path } from "./api.ts";
import {
	compact,
	gibibytes,
	useLead,
	useNetworks,
	usePools,
} from "./common.ts";
import {
	Choose,
	Field,
	Form,
	Identity,
	NameInput,
	NumberInput,
	Section,
	TextArea,
	useProject,
} from "./form.tsx";

export function ProfileForm() {
	const t = useT();
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [name, setName] = useState("");
	const [description, setDescription] = useState("");
	const [cpu, setCpu] = useState("");
	const [memory, setMemory] = useState("");
	const [pool, setPool] = useState("");
	const [size, setSize] = useState("");
	const [network, setNetwork] = useState("");
	const [userData, setUserData] = useState("");
	const pools = usePools().data;
	const networks = useNetworks(project).data?.filter((item) => item.managed);

	return (
		<Form
			name={name}
			summary={[
				["Processor threads", cpu || t("Default")],
				["Memory", memory ? t("{memory} GiB", { memory }) : t("Default")],
				[
					"Root disk",
					pool && pool !== "none"
						? [size && t("{size} GiB", { size }), pool]
								.filter(Boolean)
								.join(t(" on "))
						: undefined,
				],
				["Network", network === "none" ? undefined : network],
				["Project", project],
			]}
			submit={async (report) => {
				const devices: Record<string, Record<string, string>> = {};
				if (pool && pool !== "none")
					devices.root = compact({
						type: "disk",
						path: "/",
						pool,
						size: gibibytes(size),
					});
				if (network && network !== "none")
					devices.eth0 = { type: "nic", name: "eth0", network };
				await create(
					path(["profiles"], { project }),
					{
						name,
						description,
						devices,
						config: compact({
							"limits.cpu": cpu,
							"limits.memory": gibibytes(memory),
							"cloud-init.user-data": userData,
						}),
					},
					report,
				);
				return () =>
					lead(project, "profiles", { item: scopedKey({ project, name }) });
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
			<Section title="Resources">
				<Field label={t("Processor threads")}>
					<NumberInput
						placeholder={t("Default")}
						value={cpu}
						onValue={setCpu}
					/>
				</Field>
				<Field label={t("Memory (GiB)")}>
					<NumberInput
						decimal
						placeholder={t("Default")}
						value={memory}
						onValue={setMemory}
					/>
				</Field>
				<Choose
					label={t("Root disk pool")}
					value={pool}
					onChange={setPool}
					options={[
						{ value: "none", label: "None" },
						...(pools ?? []).map(({ name }) => ({ value: name, label: name })),
					]}
				/>
				<Field label={t("Root disk (GiB)")}>
					<NumberInput
						decimal
						disabled={!pool || pool === "none"}
						placeholder={t("Default")}
						value={size}
						onValue={setSize}
					/>
				</Field>
			</Section>
			<Section title="Network and startup">
				<Choose
					label={t("Network")}
					value={network}
					onChange={setNetwork}
					options={[
						{ value: "none", label: "None" },
						...(networks ?? []).map(({ name }) => ({
							value: name,
							label: name,
						})),
					]}
				/>
				<Field
					label={t("Cloud-init user data")}
					span={3}
					info={
						<Info about="cloud-init user data" page="cloud-init/">
							{t(
								"User data for cloud-init, applied on first start by images of the cloud variant.",
							)}
						</Info>
					}
				>
					<TextArea
						rows={4}
						placeholder="#cloud-config"
						value={userData}
						onChange={(event) => setUserData(event.target.value)}
					/>
				</Field>
			</Section>
		</Form>
	);
}
