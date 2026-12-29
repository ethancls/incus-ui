// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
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
	Advanced,
	Choose,
	Field,
	Form,
	Input,
	NumberInput,
	Row,
	TextArea,
	useProject,
} from "./form.tsx";

export function ProfileForm() {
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
			<Field label="Name">
				<Input
					required
					pattern="[^\/\s]+"
					data-hint="No spaces or slashes"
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
			<Row>
				<Field label="Processor threads">
					<NumberInput placeholder="Default" value={cpu} onValue={setCpu} />
				</Field>
				<Field label="Memory (GiB)">
					<NumberInput
						decimal
						placeholder="Default"
						value={memory}
						onValue={setMemory}
					/>
				</Field>
				<Choose
					label="Root disk pool"
					value={pool}
					onChange={setPool}
					options={[
						{ value: "none", label: "None" },
						...(pools ?? []).map(({ name }) => ({ value: name, label: name })),
					]}
				/>
				<Field label="Root disk (GiB)">
					<NumberInput
						decimal
						disabled={!pool || pool === "none"}
						placeholder="Default"
						value={size}
						onValue={setSize}
					/>
				</Field>
			</Row>
			<Choose
				label="Network"
				value={network}
				onChange={setNetwork}
				options={[
					{ value: "none", label: "None" },
					...(networks ?? []).map(({ name }) => ({ value: name, label: name })),
				]}
			/>
			{projectField}
			<Advanced>
				<Field
					label="Cloud-init user data"
					info={
						<Info about="cloud-init user data" page="cloud-init/">
							User data for cloud-init, applied on first start by images of the
							cloud variant.
						</Info>
					}
				>
					<TextArea
						placeholder="#cloud-config"
						value={userData}
						onChange={(event) => setUserData(event.target.value)}
					/>
				</Field>
			</Advanced>
		</Form>
	);
}
