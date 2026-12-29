// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { EnableClustering } from "@/cluster/enable";
import { type Column, DataTable, Ring } from "@/layout/data-table";
import { PageHeader } from "@/layout/page-header";
import { type HostResources, readResources } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import { LoadError, RefreshButton } from "@/monitoring/panels";
import type { ResourceScope } from "../../shared/data/src/index.ts";
import {
	type Certificate,
	type Pool,
	readCertificates,
	readServerDetails,
	readStoragePools,
	type ServerDetails,
} from "./api.ts";
import { muted, nameColumn } from "./columns.tsx";
import { useResource } from "./use-resource.ts";

type Server = ServerDetails & {
	host?: HostResources & { cpu: { sockets?: { name?: string }[] } };
	pools?: Pool[];
	certificates?: Certificate[];
};

async function read(
	scope: ResourceScope,
	signal: AbortSignal,
): Promise<Server> {
	// Restricted certificates cannot read everything.
	const optional = <T,>(promise: Promise<T>) => promise.catch(() => undefined);
	const [details, host, pools, certificates] = await Promise.all([
		readServerDetails(signal),
		optional(readResources(signal)),
		optional(readStoragePools(scope, signal)),
		optional(readCertificates(signal)),
	]);
	return { ...details, host, pools, certificates };
}

const share = ({ space }: Pool) =>
	space?.total ? (space.used / space.total) * 100 : undefined;

const poolColumns: Column<Pool>[] = [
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
];

const certificateColumns: Column<Certificate>[] = [
	nameColumn(),
	{ key: "type", label: "Type", value: (item) => item.type },
	{
		key: "restricted",
		label: "Restricted",
		value: (item) => (item.restricted ? "Yes" : "No"),
	},
	{
		key: "fingerprint",
		label: "Fingerprint",
		value: (item) => item.fingerprint.slice(0, 12),
		cell: (item) => muted(item.fingerprint.slice(0, 12)),
	},
];

export function ServerPage() {
	const { data, error, refresh } = useResource(read);
	const loading = !data && !error;
	const text = (key: string) => String(data?.environment[key] ?? "");
	const host = data?.host;
	const facts = [
		["Host", text("server_name")],
		["Version", text("server_version")],
		["System", `${text("os_name")} ${text("os_version")}`.trim()],
		["Kernel", text("kernel_version")],
		["Architecture", text("kernel_architecture")],
		["Instance drivers", text("driver")],
		["Processor", host?.cpu.sockets?.[0]?.name ?? ""],
		["Threads", String(host?.cpu.total ?? "")],
		[
			"Memory",
			host
				? `${formatBytes(host.memory.used)} of ${formatBytes(host.memory.total)}`
				: "",
		],
		["API extensions", String(data?.api_extensions?.length ?? "")],
	];

	return (
		<>
			<PageHeader title="Server">
				<RefreshButton onRefresh={refresh} />
				<EnableClustering />
			</PageHeader>
			<div className="space-y-6">
				{error && (
					<LoadError message={error} stale={!!data} onRetry={refresh} />
				)}
				{(data || loading) && (
					<dl className="grid gap-x-6 gap-y-5 px-3 text-sm sm:grid-cols-3">
						{facts.map(([label, value]) => (
							<div key={label} className="min-w-0">
								<dt className="text-[13px] text-muted-foreground">{label}</dt>
								<dd className="mt-1 break-words">
									{loading ? (
										<Skeleton className="h-3.5 w-24" />
									) : (
										value || "None"
									)}
								</dd>
							</div>
						))}
					</dl>
				)}
				{(loading || !!data?.pools?.length) && (
					<section>
						<h2 className="mb-1 px-3 text-sm font-medium">Storage</h2>
						<DataTable
							label="Storage"
							loading={loading}
							rows={data?.pools ?? []}
							columns={poolColumns}
							rowKey={(pool) => pool.name}
							rowLabel={(pool) => pool.name}
							load={share}
						/>
					</section>
				)}
				{!!data?.certificates?.length && (
					<section>
						<h2 className="mb-1 px-3 text-sm font-medium">Certificates</h2>
						<DataTable
							label="Certificates"
							rows={data.certificates}
							columns={certificateColumns}
							rowKey={(item) => item.fingerprint}
							rowLabel={(item) => item.name}
						/>
					</section>
				)}
			</div>
		</>
	);
}
