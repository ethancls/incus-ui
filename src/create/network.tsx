// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Checkbox, Info } from "@/layout/controls";
import { compact, useLead, useNetworks } from "./common.ts";
import {
	Advanced,
	Choose,
	Field,
	Form,
	Input,
	NameInput,
	NumberInput,
	Row,
	useProject,
} from "./form.tsx";
import { createOnMembers } from "./members.ts";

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
	const t = useT();
	const custom = value !== "auto" && value !== "none";
	return (
		<div className="min-w-0 space-y-2">
			<Choose
				label={label}
				value={custom ? "custom" : value}
				onChange={(next) => onChange(next === "custom" ? "" : next)}
				options={[
					{ value: "auto", label: "Automatic" },
					{ value: "none", label: "None" },
					{ value: "custom", label: "Custom" },
				]}
			/>
			{custom && (
				<Input
					required
					aria-label={t("{label} address", { label: label })}
					placeholder={example}
					pattern="[0-9a-fA-F.:]+/[0-9]{1,3}"
					data-hint={t("An address with its prefix, such as {example}", {
						example: example,
					})}
					value={value}
					onChange={(event) => onChange(event.target.value)}
				/>
			)}
		</div>
	);
}

export function NetworkForm() {
	const t = useT();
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
			name={name}
			submit={async (report) => {
				if (attached && !parent)
					throw new Error(t("Choose a parent interface."));
				if (type === "ovn" && !uplink)
					throw new Error(t("Choose an uplink network."));
				await createOnMembers(
					"networks",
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
					{ project },
				);
				return () => lead(project, "networks", { network: name });
			}}
		>
			<Field label={t("Name")}>
				<NameInput
					maxLength={bridged ? 15 : 63}
					pattern="[a-zA-Z][a-zA-Z0-9_.\-]*"
					data-hint={t(
						"Letters, digits, dots, hyphens and underscores, starting with a letter",
					)}
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field>
			<Choose
				label={t("Type")}
				info={
					<Info about="network types" page="explanation/networks/">
						<p>
							<strong>{t("Bridge")}</strong>
							{t(
								"A network Incus runs itself, with its own IP range and DHCP.",
							)}
						</p>
						<p>
							<strong>{t("Other types")}</strong>
							{t(
								"Attach instances to an existing interface (physical, macvlan, sriov) or to OVN.",
							)}
						</p>
					</Info>
				}
				value={type}
				onChange={(next) => setType(next as NetworkType)}
				options={[...types]}
			/>
			{bridged && (
				<Row>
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
				</Row>
			)}
			{attached && (
				<Choose
					label={t("Parent interface")}
					value={parent}
					onChange={setParent}
					options={interfaces?.map((item) => item.name)}
				/>
			)}
			{type === "ovn" && (
				<Choose
					label={t("Uplink network")}
					value={uplink}
					onChange={setUplink}
					options={uplinks?.map((item) => item.name)}
				/>
			)}
			{projectField}
			<Advanced>
				<Field label={t("Description")}>
					<Input
						value={description}
						onChange={(event) => setDescription(event.target.value)}
					/>
				</Field>
				{bridged && <Checkbox label="NAT" checked={nat} onChange={setNat} />}
				{attached && (
					<Field label="VLAN">
						<NumberInput value={vlan} onValue={setVlan} />
					</Field>
				)}
			</Advanced>
		</Form>
	);
}
