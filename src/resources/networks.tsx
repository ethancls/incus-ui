// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { statusLabel, translate, useT } from "@/i18n";
import type { Column } from "@/layout/data-table";
import { Status } from "@/monitoring/panels";
import { deleteNetwork, type Network, readNetworks } from "./api.ts";
import {
	nameColumn,
	projectColumn,
	scopedKey,
	usedColumn,
} from "./columns.tsx";
import { NetworkEditor } from "./network-editor.tsx";
import { ResourcePage } from "./resource-page.tsx";

const address = (network: Network, family: "ipv4" | "ipv6") => {
	const value = network.config?.[`${family}.address`];
	return value === "none" ? undefined : value;
};

const columns: Column<Network>[] = [
	nameColumn(),
	{ key: "type", label: "Type", value: (network) => network.type },
	{
		key: "managed",
		label: "Managed",
		value: (network) => (network.managed ? translate("Yes") : translate("No")),
	},
	{ key: "ipv4", label: "IPv4", value: (n) => address(n, "ipv4") },
	{ key: "ipv6", label: "IPv6", value: (n) => address(n, "ipv6") },
	projectColumn(),
	usedColumn(),
	{
		key: "state",
		label: "State",
		value: (n) => n.status || undefined,
		cell: (n) => statusLabel(n.status ?? ""),
	},
];

export function NetworksPage() {
	const t = useT();
	return (
		<ResourcePage
			title={t("Networks")}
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
			removable={(network) => network.managed && !network.used_by?.length}
		/>
	);
}
