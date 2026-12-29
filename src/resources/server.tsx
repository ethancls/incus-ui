// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { translate, useT } from "@/i18n";
import { Copy } from "@/layout/controls";
import { type Column, DataTable, Ring } from "@/layout/data-table";
import { PageHeader } from "@/layout/page-header";
import { type HostResources, readResources, request } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import { LoadError, RefreshButton } from "@/monitoring/panels";
import type { ResourceScope } from "../../shared/data/src/index.ts";
import {
	type Certificate,
	type Pool,
	readCertificates,
	readStoragePools,
	type ServerDetails,
} from "./api.ts";
import { muted, nameColumn } from "./columns.tsx";
import { readTagged } from "./editing/api.ts";
import { ServerConfig } from "./server-config.tsx";
import { useResource } from "./use-resource.ts";

type Server = ServerDetails & {
	config?: Record<string, string>;
	etag?: string;
	endpoints?: string[];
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
	const [details, host, pools, certificates, endpoints] = await Promise.all([
		readTagged<ServerDetails & { config?: Record<string, string> }>(
			"/1.0",
			signal,
		),
		optional(readResources(signal)),
		optional(readStoragePools(scope, signal)),
		optional(readCertificates(signal)),
		optional(request<string[]>("/", { signal }).then((r) => r.metadata ?? [])),
	]);
	return {
		...details.data,
		config: details.data.config,
		etag: details.etag,
		host,
		pools,
		certificates,
		endpoints,
	};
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
];

const certificateColumns: Column<Certificate>[] = [
	nameColumn(),
	{
		key: "type",
		label: "Type",
		value: (item) => item.type,
		cell: (item) =>
			translate(
				{ server: "Server", client: "Client", metrics: "Metrics" }[item.type] ??
					item.type,
			),
	},
	{
		key: "restricted",
		label: "Restricted",
		value: (item) => (item.restricted ? translate("Yes") : translate("No")),
	},
	{
		key: "fingerprint",
		label: "Fingerprint",
		value: (item) => item.fingerprint.slice(0, 12),
		cell: (item) => (
			<Copy mono value={item.fingerprint}>
				{item.fingerprint.slice(0, 12)}
			</Copy>
		),
	},
];

export function ServerPage() {
	const t = useT();
	const { data, error, refresh } = useResource(read);
	const loading = !data && !error;
	const text = (key: string) => String(data?.environment[key] ?? "");
	const host = data?.host;
	const facts = [
		["Host", text("server_name")],
		["Version", text("server_version")],
		[
			"System",
			t("{text} {text2}", {
				text: text("os_name"),
				text2: text("os_version"),
			}).trim(),
		],
		["Kernel", text("kernel_version")],
		["Architecture", text("kernel_architecture")],
		["Instance drivers", text("driver")],
		["Processor", host?.cpu.sockets?.[0]?.name ?? ""],
		["Threads", String(host?.cpu.total ?? "")],
		[
			"Memory",
			host
				? t("{used} of {total}", {
						used: formatBytes(host.memory.used),
						total: formatBytes(host.memory.total),
					})
				: "",
		],
		["API extensions", String(data?.api_extensions?.length ?? "")],
		["API endpoints", (data?.endpoints ?? []).join(", ")],
	];

	return (
		<>
			<PageHeader title={t("Server")}>
				<RefreshButton onRefresh={refresh} />
			</PageHeader>
			<div className="space-y-6">
				{error && (
					<LoadError message={error} stale={!!data} onRetry={refresh} />
				)}
				{(data || loading) && (
					<dl className="grid gap-x-6 gap-y-5 px-3 text-sm sm:grid-cols-3">
						{facts.map(([label, value]) => (
							<div key={label} className="min-w-0">
								<dt className="text-[13px] text-muted-foreground">
									{t(label)}
								</dt>
								<dd className="mt-1 break-words">
									{loading ? (
										<Skeleton className="h-3.5 w-24" />
									) : (
										value || t("None")
									)}
								</dd>
							</div>
						))}
					</dl>
				)}
				{data && (
					<section className="space-y-2">
						<ServerConfig
							key={data.etag ?? ""}
							config={data.config ?? {}}
							etag={data.etag ?? ""}
							onReload={refresh}
						/>
					</section>
				)}
				{(loading || !!data?.pools?.length) && (
					<section>
						<h2 className="mb-1 px-3 text-sm font-medium">{t("Storage")}</h2>
						<DataTable
							label={t("Storage")}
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
						<h2 className="mb-1 px-3 text-sm font-medium">
							{t("Certificates")}
						</h2>
						<DataTable
							label={t("Certificates")}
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
