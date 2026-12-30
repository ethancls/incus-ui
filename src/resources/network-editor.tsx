// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { path } from "@/create/api";
import { translate, useT } from "@/i18n";
import { list } from "@/instance/api";
import { useLoad } from "@/instance/use-load";
import { Copy } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { request } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import type { Network } from "./api.ts";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";
import { Tabs } from "./editing/parts.tsx";
import { Failure, Lines, ListTab } from "./editing/ui.tsx";
import { Balancers, Forwards, Peers } from "./network-children.tsx";
import { Rename } from "./rename.tsx";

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
	{ key: "type", label: "Type", value: (l) => l.type, card: "side" },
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
	const fields = [
		["State", data.state],
		["Type", data.type],
		["MAC", data.hwaddr && <Copy mono key="mac" value={data.hwaddr} />],
		["MTU", data.mtu],
		[
			"Addresses",
			data.addresses?.map((a) => (
				<span key={a.address} className="mr-3 inline-block">
					<Copy mono value={`${a.address}/${a.netmask}`} />
				</span>
			)),
		],
		["Received", data.counters && formatBytes(data.counters.bytes_received)],
		["Sent", data.counters && formatBytes(data.counters.bytes_sent)],
		["Packets received", data.counters?.packets_received],
		["Packets sent", data.counters?.packets_sent],
	] as const;
	return (
		<dl className="grid gap-4 sm:grid-cols-2">
			{fields.map(([label, value]) => (
				<div key={label}>
					<dt className="text-[13px] text-muted-foreground">{t(label)}</dt>
					<dd className="mt-1 break-all tabular-nums">{value || t("None")}</dd>
				</div>
			))}
		</dl>
	);
}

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
		<div className="space-y-5">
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
