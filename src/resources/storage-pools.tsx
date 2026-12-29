// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type Column, Ring } from "@/layout/data-table";
import { formatBytes } from "@/monitoring/format";
import { deletePool, type Pool, readStoragePools } from "./api.ts";
import { muted, nameColumn } from "./columns.tsx";
import { configFields } from "./details.tsx";
import { PoolEditor } from "./pool-editor.tsx";
import { ResourcePage } from "./resource-page.tsx";

const share = ({ space }: Pool) =>
	space?.total ? (space.used / space.total) * 100 : undefined;

const columns: Column<Pool>[] = [
	nameColumn(),
	{ key: "driver", label: "Driver", value: (pool) => pool.driver },
	{
		key: "usage",
		label: "Usage",
		value: share,
		cell: (pool) => (
			<Ring value={share(pool)} label={`Usage of ${pool.name}`} />
		),
	},
	{
		key: "space",
		label: "Space",
		value: (pool) => pool.space?.used,
		cell: (pool) =>
			muted(
				pool.space
					? `${formatBytes(pool.space.used)} of ${formatBytes(pool.space.total)}`
					: "",
			),
	},
	{
		key: "volumes",
		label: "Volumes",
		value: (pool) => pool.volumes,
		align: "right",
	},
	{ key: "status", label: "Status", value: (pool) => pool.status || undefined },
];

export function StoragePoolsPage() {
	return (
		<ResourcePage
			title="Storage Pools"
			read={readStoragePools}
			columns={columns}
			rowKey={(pool) => pool.name}
			rowLabel={(pool) => pool.name}
			load={share}
			param="pool"
			details={(pool) => [
				["Description", pool.description],
				["Driver", pool.driver],
				["Used", pool.space && formatBytes(pool.space.used)],
				["Total", pool.space && formatBytes(pool.space.total)],
				...configFields(pool.config),
			]}
			usedBy={(pool) => pool.used_by}
			remove={deletePool}
			editor={(pool, { refresh }) => (
				<PoolEditor pool={pool} refresh={refresh} />
			)}
			removable={(pool) => !pool.used_by?.length}
		/>
	);
}
