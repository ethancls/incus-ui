// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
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
	Field,
	Form,
	Input,
	Row,
	Select,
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
				if (pool)
					devices.root = compact({
						type: "disk",
						path: "/",
						pool,
						size: gibibytes(size),
					});
				if (network) devices.eth0 = { type: "nic", name: "eth0", network };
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
					autoFocus
					required
					pattern="[^\/\s]+"
					title="No spaces or slashes"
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
				<Field label="CPUs">
					<Input
						type="number"
						min={1}
						placeholder="Default"
						value={cpu}
						onChange={(event) => setCpu(event.target.value)}
					/>
				</Field>
				<Field label="Memory (GiB)">
					<Input
						type="number"
						min={0.125}
						step="any"
						placeholder="Default"
						value={memory}
						onChange={(event) => setMemory(event.target.value)}
					/>
				</Field>
				<Field label="Root disk pool">
					<Select value={pool} onChange={(e) => setPool(e.target.value)}>
						<option value="">None</option>
						{pools?.map((item) => (
							<option key={item.name}>{item.name}</option>
						))}
					</Select>
				</Field>
				<Field label="Root disk (GiB)">
					<Input
						type="number"
						min={1}
						step="any"
						disabled={!pool}
						placeholder="Default"
						value={size}
						onChange={(event) => setSize(event.target.value)}
					/>
				</Field>
			</Row>
			<Field label="Network">
				<Select value={network} onChange={(e) => setNetwork(e.target.value)}>
					<option value="">None</option>
					{networks?.map((item) => (
						<option key={item.name}>{item.name}</option>
					))}
				</Select>
			</Field>
			{projectField}
			<Advanced>
				<Field label="Cloud-init user data">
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
