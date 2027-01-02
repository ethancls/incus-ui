// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Checkbox, Info } from "@/layout/controls";
import { Choices } from "./choices.tsx";
import { compact, useLead, useNetworks } from "./common.ts";
import {
	Checks,
	Choose,
	Field,
	Form,
	Identity,
	Input,
	NameInput,
	NumberInput,
	Section,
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
		<>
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
			<Field label={t("{label} address", { label: label })}>
				<Input
					required={custom}
					disabled={!custom}
					placeholder={custom ? example : ""}
					pattern="[0-9a-fA-F.:]+/[0-9]{1,3}"
					data-hint={t("An address with its prefix, such as {example}", {
						example: example,
					})}
					value={custom ? value : ""}
					onChange={(event) => onChange(event.target.value)}
				/>
			</Field>
		</>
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
	const shown = (address: string) =>
		address === "auto"
			? t("Automatic")
			: address === "none"
				? t("None")
				: address;
	const attached = type !== "bridge" && type !== "ovn";

	return (
		<Form
			name={name}
			summary={[
				["Type", type],
				...(attached
					? [
							["Parent interface", parent] as [string, string],
							["VLAN", vlan] as [string, string],
						]
					: type === "ovn"
						? [["Uplink network", uplink] as [string, string]]
						: [
								["IPv4", shown(ipv4)] as [string, string],
								["IPv6", shown(ipv6)] as [string, string],
								["NAT", nat ? t("Yes") : t("No")] as [string, string],
							]),
				["Project", project],
			]}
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
			<Identity
				beside={projectField}
				description={description}
				onDescription={setDescription}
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
			</Identity>
			<Section title="Network">
				<Choices
					label={t("Type")}
					span={2}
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
					onChange={setType}
					options={types.map((key) => ({ key, label: key }))}
				/>
				{bridged && (
					<Checks span={2}>
						<Checkbox label="NAT" checked={nat} onChange={setNat} />
					</Checks>
				)}
				{attached && (
					<>
						<Choose
							label={t("Parent interface")}
							value={parent}
							onChange={setParent}
							options={interfaces?.map((item) => item.name)}
						/>
						<Field label="VLAN">
							<NumberInput value={vlan} onValue={setVlan} />
						</Field>
					</>
				)}
				{type === "ovn" && (
					<Choose
						label={t("Uplink network")}
						span={2}
						value={uplink}
						onChange={setUplink}
						options={uplinks?.map((item) => item.name)}
					/>
				)}
			</Section>
			{bridged && (
				<Section title="Addresses">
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
				</Section>
			)}
		</Form>
	);
}
