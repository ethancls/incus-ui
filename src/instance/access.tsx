// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";
import { Copy } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { AccessIcon } from "@/layout/icons";
import { instancePath, list } from "./api.ts";
import { useInstance } from "./context.ts";
import { ListTab } from "./table.tsx";
import { useLoad } from "./use-load.ts";

interface AccessEntry {
	identifier: string;
	provider: string;
	role: string;
}

const columns: Column<AccessEntry>[] = [
	{
		key: "identifier",
		label: "Identifier",
		value: (entry) => entry.identifier,
		cell: (entry) => <Copy mono value={entry.identifier} />,
	},
	{ key: "provider", label: "Provider", value: (entry) => entry.provider },
	{ key: "role", label: "Role", value: (entry) => entry.role },
];

export function InstanceAccess() {
	const t = useT();
	const { instance } = useInstance();
	const url = instancePath(instance, "/access");
	const { data, error } = useLoad(url, (signal) =>
		list<AccessEntry>(url, signal),
	);
	return (
		<ListTab
			label={t("Access")}
			rows={data}
			error={error}
			columns={columns}
			rowKey={(entry) => `${entry.provider}/${entry.identifier}`}
			emptyIcon={AccessIcon}
			actions={() => null}
		/>
	);
}
