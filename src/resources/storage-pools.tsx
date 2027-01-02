// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { translate, useT } from "@/i18n";
import { type Column, Ring } from "@/layout/data-table";
import { formatBytes } from "@/monitoring/format";
import { Status } from "@/monitoring/panels";
import { deletePool, type Pool, readStoragePools } from "./api.ts";
import { muted, nameColumn } from "./columns.tsx";
import { inUse } from "./kept.ts";
import { PoolEditor } from "./pool-editor.tsx";
import { ResourcePage } from "./resource-page.tsx";

const share = ({ space }: Pool) =>
	space?.total ? (space.used / space.total) * 100 : undefined;

const columns: Column<Pool>[] = [
	nameColumn(),
	{
		key: "driver",
		label: "Driver",
		value: (pool) => pool.driver,
		card: "line",
	},
	{
		key: "usage",
		label: "Usage",
		value: share,
		cell: (pool) => (
			<Ring
				value={share(pool)}
				color="var(--series-3)"
				label={translate("Usage of {name}", { name: pool.name })}
			/>
		),
	},
	{
		key: "space",
		label: "Space",
		card: "line",
		value: (pool) => pool.space?.used,
		cell: (pool) =>
			muted(
				pool.space
					? translate("{used} of {total}", {
							used: formatBytes(pool.space.used),
							total: formatBytes(pool.space.total),
						})
					: "",
			),
	},
	{
		key: "volumes",
		label: "Volumes",
		priority: 2,
		value: (pool) => pool.volumes,
		align: "right",
	},
	{
		key: "status",
		label: "Status",
		card: "side",
		brief: (pool) => <Status pill status={pool.status} />,
		value: (pool) => pool.status || undefined,
		cell: (pool) =>
			pool.status ? <Status status={pool.status} /> : translate("None"),
	},
];

export function StoragePoolsPage() {
	const t = useT();
	return (
		<ResourcePage
			title={t("Storage Pools")}
			kind="pool"
			empty={{
				title: t("No storage pool yet"),
				help: t("A pool stores instance disks, volumes and images."),
			}}
			read={readStoragePools}
			columns={columns}
			rowKey={(pool) => pool.name}
			rowLabel={(pool) => pool.name}
			load={share}
			param="pool"
			details={(pool) => [
				["Driver", pool.driver],
				["Used", pool.space && formatBytes(pool.space.used)],
				["Total", pool.space && formatBytes(pool.space.total)],
			]}
			usedBy={(pool) => pool.used_by}
			creates="pool"
			remove={deletePool}
			editor={(pool, { refresh }) => (
				<PoolEditor pool={pool} refresh={refresh} />
			)}
			blocked={(pool) => inUse(pool.used_by)}
		/>
	);
}
