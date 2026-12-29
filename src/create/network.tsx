// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { create, path } from "./api.ts";
import { compact, useLead, useNetworks } from "./common.ts";
import {
	Advanced,
	Check,
	Field,
	Form,
	Input,
	Select,
	useProject,
} from "./form.tsx";

const types = ["bridge", "macvlan", "physical", "sriov", "ovn"] as const;
type NetworkType = (typeof types)[number];

function Address({
	label,
	example,
	value,
	onChange,
}: {
	label: string;
	example: string;
	value: string;
	onChange(value: string): void;
}) {
	const custom = value !== "auto" && value !== "none";
	return (
		<div className="space-y-2">
			<Field label={label}>
				<Select
					value={custom ? "custom" : value}
					onChange={(event) =>
						onChange(event.target.value === "custom" ? "" : event.target.value)
					}
				>
					<option value="auto">Automatic</option>
					<option value="none">None</option>
					<option value="custom">Custom</option>
				</Select>
			</Field>
			{custom && (
				<Input
					required
					aria-label={`${label} address`}
					placeholder={example}
					pattern="[0-9a-fA-F.:]+/[0-9]{1,3}"
					title={`An address with its prefix, such as ${example}`}
					value={value}
					onChange={(event) => onChange(event.target.value)}
				/>
			)}
		</div>
	);
}

export function NetworkForm() {
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [name, setName] = useState("");
	const [type, setType] = useState<NetworkType>("bridge");
	const [ipv4, setIpv4] = useState("auto");
	const [ipv6, setIpv6] = useState("auto");
	const [nat, setNat] = useState(true);
	const [parent, setParent] = useState("");
	const [vlan, setVlan] = useState("");
	const [uplink, setUplink] = useState("");
	const [description, setDescription] = useState("");
	const networks = useNetworks(project).data;
	const interfaces = useNetworks("default").data?.filter(
		(item) => !item.managed && item.type !== "loopback",
	);
	const uplinks = networks?.filter(
		(item) => item.managed && ["bridge", "physical"].includes(item.type),
	);
	const bridged = type === "bridge";
	const attached = type !== "bridge" && type !== "ovn";

	return (
		<Form
			submit={async (report) => {
				await create(
					path(["networks"], { project }),
					{
						name,
						type,
						description,
						config: compact({
							...(bridged && {
								"ipv4.address": ipv4,
								"ipv6.address": ipv6,
								"ipv4.nat": ipv4 === "none" ? "" : String(nat),
								"ipv6.nat": ipv6 === "none" ? "" : String(nat),
							}),
							...(attached && { parent, vlan }),
							...(type === "ovn" && { network: uplink }),
						}),
					},
					report,
				);
				return () => lead(project, "networks", { network: name });
			}}
		>
			<Field label="Name">
				<Input
					autoFocus
					required
					maxLength={bridged ? 15 : 63}
					pattern="[a-zA-Z][a-zA-Z0-9_.\-]*"
					title="Letters, digits, dots, hyphens and underscores, starting with a letter"
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field>
			<Field label="Type">
				<Select
					value={type}
					onChange={(event) => setType(event.target.value as NetworkType)}
				>
					{types.map((item) => (
						<option key={item}>{item}</option>
					))}
				</Select>
			</Field>
			{bridged && (
				<>
					<Address
						label="IPv4"
						example="10.10.0.1/24"
						value={ipv4}
						onChange={setIpv4}
					/>
					<Address
						label="IPv6"
						example="fd00:10::1/64"
						value={ipv6}
						onChange={setIpv6}
					/>
				</>
			)}
			{attached && (
				<Field label="Parent interface">
					<Select
						required
						value={parent}
						onChange={(e) => setParent(e.target.value)}
					>
						<option value="">Choose</option>
						{interfaces?.map((item) => (
							<option key={item.name}>{item.name}</option>
						))}
					</Select>
				</Field>
			)}
			{type === "ovn" && (
				<Field label="Uplink network">
					<Select
						required
						value={uplink}
						onChange={(e) => setUplink(e.target.value)}
					>
						<option value="">Choose</option>
						{uplinks?.map((item) => (
							<option key={item.name}>{item.name}</option>
						))}
					</Select>
				</Field>
			)}
			{projectField}
			<Advanced>
				<Field label="Description">
					<Input
						value={description}
						onChange={(event) => setDescription(event.target.value)}
					/>
				</Field>
				{bridged && (
					<Check
						label="NAT"
						checked={nat}
						onChange={(event) => setNat(event.target.checked)}
					/>
				)}
				{attached && (
					<Field label="VLAN">
						<Input
							type="number"
							min={1}
							max={4094}
							value={vlan}
							onChange={(event) => setVlan(event.target.value)}
						/>
					</Field>
				)}
			</Advanced>
		</Form>
	);
}
