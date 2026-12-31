// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { path } from "@/create/api";
import { formatNumber, statusLabel, translate, useT } from "@/i18n";
import { list } from "@/instance/api";
import { useLoad } from "@/instance/use-load";
import { Copy } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { Group, Groups, Row } from "@/layout/pairs";
import { request } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import { Status } from "@/monitoring/panels";
import type { Network } from "./api.ts";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";
import { Tabs } from "./editing/parts.tsx";
import { Failure, Lines, ListTab } from "./editing/ui.tsx";
import { Balancers, Forwards, Peers } from "./network-children.tsx";
import { Rename } from "./rename.tsx";
import { wordFor } from "./words.ts";

interface Lease {
	hostname: string;
	address: string;
	hwaddr: string;
	type: string;
}

const leaseColumns: Column<Lease>[] = [
	{ key: "hostname", label: "Hostname", value: (l) => l.hostname || undefined },
	{
		key: "address",
		label: "Address",
		card: "line",
		value: (l) => l.address,
		cell: (l) => <Copy mono value={l.address} />,
	},
	{
		key: "mac",
		label: "MAC",
		priority: 2,
		value: (l) => l.hwaddr || undefined,
		cell: (l) =>
			l.hwaddr ? <Copy mono value={l.hwaddr} /> : translate("None"),
	},
	{ key: "type", label: "Type", value: (l) => wordFor(l.type), card: "side" },
];

function Leases({ url }: { url: string }) {
	const t = useT();
	const { data, error } = useLoad(
		url,
		(signal) => list<Lease>(url, signal),
		10_000,
	);
	return (
		<ListTab
			label={t("Leases")}
			rows={data}
			error={error}
			columns={leaseColumns}
			rowKey={(lease) =>
				t("{address} {hwaddr} {hostname}", {
					address: lease.address,
					hwaddr: lease.hwaddr,
					hostname: lease.hostname,
				})
			}
		/>
	);
}

interface NetworkState {
	state: string;
	type: string;
	hwaddr: string;
	mtu: number;
	addresses: { address: string; netmask: string; scope: string }[] | null;
	counters: {
		bytes_received: number;
		bytes_sent: number;
		packets_received: number;
		packets_sent: number;
	} | null;
}

function State({ url }: { url: string }) {
	const t = useT();
	const { data, error } = useLoad(
		url,
		async (signal) => (await request<NetworkState>(url, { signal })).metadata,
		5000,
	);
	if (error) return <Failure>{error}</Failure>;
	if (!data) return <Lines />;
	const { counters } = data;
	return (
		<Groups>
			<Group title={t("Interface")}>
				<Row label={t("State")}>{statusLabel(data.state)}</Row>
				<Row label={t("Type")}>{wordFor(data.type)}</Row>
				<Row label="MAC">
					{data.hwaddr ? <Copy mono value={data.hwaddr} /> : t("None")}
				</Row>
				<Row label="MTU">{data.mtu || t("None")}</Row>
				<Row label={t("Addresses")}>
					{data.addresses?.length
						? data.addresses.map(({ address: ip, netmask }) => (
								<div key={ip}>
									<Copy mono value={`${ip}/${netmask}`} />
								</div>
							))
						: t("None")}
				</Row>
			</Group>
			{counters && (
				<Group title={t("Traffic")}>
					<Row label={t("Received")}>
						{formatBytes(counters.bytes_received)}
					</Row>
					<Row label={t("Sent")}>{formatBytes(counters.bytes_sent)}</Row>
					<Row label={t("Packets received")}>
						{formatNumber(counters.packets_received)}
					</Row>
					<Row label={t("Packets sent")}>
						{formatNumber(counters.packets_sent)}
					</Row>
				</Group>
			)}
		</Groups>
	);
}

/** The address a network gives one family, unless it is turned off. */
export const address = (network: Network, family: "ipv4" | "ipv6") => {
	const value = network.config?.[`${family}.address`];
	return value === "none" ? undefined : value;
};

export function NetworkEditor({
	network,
	refresh,
	open,
}: {
	network: Network;
	refresh(): void;
	open(id: string): void;
}) {
	const t = useT();
	const { name, project, type, managed } = network;
	const url = path(["networks", name], { project });
	const sub = (part: string) => path(["networks", name, part], { project });
	const keys = useKeys(`network_${type}`);
	const ovn = type === "ovn";
	const served = managed && (ovn || type === "bridge");
	return (
		<div className="space-y-6">
			<Groups>
				<Group title={t("Details")}>
					<Row label={t("Type")}>{wordFor(type)}</Row>
					<Row label={t("Managed")}>{managed ? t("Yes") : t("No")}</Row>
					<Row label={t("Project")}>{project}</Row>
					<Row label={t("State")}>
						{network.status ? <Status status={network.status} /> : t("None")}
					</Row>
				</Group>
				{managed && (
					<Group title={t("Addresses")}>
						{(["ipv4", "ipv6"] as const).map((family) => {
							const value = address(network, family);
							return (
								<Row key={family} label={family === "ipv4" ? "IPv4" : "IPv6"}>
									{value ? <Copy mono value={value} /> : t("None")}
								</Row>
							);
						})}
					</Group>
				)}
			</Groups>
			{managed && !network.used_by?.length && (
				<Rename
					url={url}
					name={name}
					done={(next) => {
						refresh();
						open(next);
					}}
				/>
			)}
			<Tabs
				tabs={[
					managed && {
						label: "Configuration",
						content: (
							<Definition<Pick<Network, "description" | "config">>
								url={url}
								partial
								writable={["description", "config"]}
								keys={keys}
								onSaved={refresh}
							/>
						),
					},
					served && {
						label: "Leases",
						content: <Leases url={sub("leases")} />,
					},
					{ label: "State", content: <State url={sub("state")} /> },
					served && {
						label: "Forwards",
						content: <Forwards url={sub("forwards")} />,
					},
					managed &&
						ovn && {
							label: t("Load balancers"),
							content: <Balancers url={sub("load-balancers")} />,
						},
					managed &&
						ovn && {
							label: "Peers",
							content: <Peers url={sub("peers")} />,
						},
				]}
			/>
		</div>
	);
}
