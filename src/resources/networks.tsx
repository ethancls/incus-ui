// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate, useT } from "@/i18n";
import { Copy } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { Status } from "@/monitoring/panels";
import { deleteNetwork, type Network, readNetworks } from "./api.ts";
import {
	nameColumn,
	projectColumn,
	scopedKey,
	usedColumn,
} from "./columns.tsx";
import { inUse } from "./kept.ts";
import { NetworkEditor } from "./network-editor.tsx";
import { ResourcePage } from "./resource-page.tsx";

const address = (network: Network, family: "ipv4" | "ipv6") => {
	const value = network.config?.[`${family}.address`];
	return value === "none" ? undefined : value;
};

const columns: Column<Network>[] = [
	nameColumn(),
	{
		key: "type",
		label: "Type",
		value: (network) => network.type,
		card: "line",
	},
	{
		key: "managed",
		label: "Managed",
		priority: 2,
		value: (network) => (network.managed ? translate("Yes") : translate("No")),
	},
	...(["ipv4", "ipv6"] as const).map((family) => ({
		key: family,
		label: family === "ipv4" ? "IPv4" : "IPv6",
		...(family === "ipv4"
			? { card: "line" as const }
			: { priority: 2 as const }),
		value: (n: Network) => address(n, family),
		cell: (n: Network) => {
			const value = address(n, family);
			return value ? <Copy mono value={value} /> : translate("None");
		},
	})),
	projectColumn(),
	usedColumn(),
	{
		key: "state",
		label: "State",
		card: "side",
		brief: (n) => <Status pill status={n.status} />,
		value: (n) => n.status || undefined,
		cell: (n) => (n.status ? <Status status={n.status} /> : translate("None")),
	},
];

export function NetworksPage() {
	const t = useT();
	return (
		<ResourcePage
			title={t("Networks")}
			empty={{
				title: t("No network yet"),
				help: t("A managed network gives instances their addresses."),
			}}
			read={readNetworks}
			columns={columns}
			rowKey={scopedKey}
			rowLabel={(network) => network.name}
			param="network"
			itemId={(network) => network.name}
			details={(network) => [
				["Type", network.type],
				["Managed", network.managed ? t("Yes") : t("No")],
				["Project", network.project],
				[
					"State",
					<Status key="state" status={network.status}>
						{network.status}
					</Status>,
				],
			]}
			usedBy={(network) => network.used_by}
			full
			creates="network"
			remove={deleteNetwork}
			editor={(network, { refresh, open }) => (
				<NetworkEditor network={network} refresh={refresh} open={open} />
			)}
			blocked={(network) =>
				network.managed
					? inUse(network.used_by)
					: t("This network belongs to the host, not to Incus")
			}
		/>
	);
}
