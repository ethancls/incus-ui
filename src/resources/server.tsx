// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { Link } from "@tanstack/react-router";
import { History } from "@/activity/history.tsx";
import { useAnswer } from "@/auth/rights";
import { useT } from "@/i18n";
import { PageHeader } from "@/layout/page-header";
import { Group, Groups, Row } from "@/layout/pairs";
import { reach } from "@/layout/reach";
import { ReadOnly } from "@/layout/read-only";
import { type HostResources, readResources, request } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import { LoadError, RefreshButton } from "@/monitoring/panels";
import type { ResourceScope } from "../../shared/data/src/index.ts";
import type { ServerDetails } from "./api.ts";
import { readTagged } from "./editing/api.ts";
import { ServerConfig } from "./server-config.tsx";
import { useResource } from "./use-resource.ts";

type Server = ServerDetails & {
	config?: Record<string, string>;
	etag?: string;
	endpoints?: string[];
	host?: HostResources & { cpu: { sockets?: { name?: string }[] } };
};

async function read(
	_scope: ResourceScope,
	signal: AbortSignal,
): Promise<Server> {
	// Restricted certificates cannot read everything.
	const optional = <T,>(promise: Promise<T>) => promise.catch(() => undefined);
	const [details, host, endpoints] = await Promise.all([
		readTagged<ServerDetails & { config?: Record<string, string> }>(
			"/1.0",
			signal,
		),
		optional(readResources(signal)),
		optional(request<string[]>("/", { signal }).then((r) => r.metadata ?? [])),
	]);
	return {
		...details.data,
		config: details.data.config,
		etag: details.etag,
		host,
		endpoints,
	};
}

const driverNames: Record<string, string> = {
	btrfs: "Btrfs",
	ceph: "Ceph",
	cephfs: "CephFS",
	cephobject: "Ceph Object",
	linstor: "LINSTOR",
	lvm: "LVM",
	lvmcluster: "LVM cluster",
	lxc: "LXC",
	qemu: "QEMU",
	truenas: "TrueNAS",
	zfs: "ZFS",
};

type Fact = [label: string, value: string | string[]];

function Summary({ data }: { data?: Server }) {
	const t = useT();
	const host = data?.host;
	const text = (key: string) => String(data?.environment[key] ?? "");
	const driver = (name: string) =>
		name === "dir" ? t("Directory") : (driverNames[name] ?? name);
	// Incus joins the drivers with « | », and their versions in the same order.
	const versions = text("driver_version").split("|");
	const instances = text("driver")
		.split("|")
		.map((name, at): Fact => [name.trim(), versions[at]?.trim() || t("None")])
		.filter(([name]) => name);
	const storage = data?.environment.storage_supported_drivers as
		| { name: string; version: string }[]
		| undefined;
	const facts = (list: Fact[]) =>
		data ? list.filter(([, value]) => value.length) : list;

	const groups: { title: string; rows: Fact[] }[][] = [
		[
			{
				title: "System",
				rows: facts([
					[t("Host"), text("server_name")],
					[t("Version"), text("server_version")],
					[
						t("Operating system"),
						[text("os_name"), text("os_version")].join(" ").trim(),
					],
					[t("Kernel"), text("kernel_version")],
					[t("Architecture"), text("kernel_architecture")],
					[t("Firewall"), text("firewall")],
				]),
			},
			{
				title: "Hardware",
				rows: facts([
					[t("Processor"), host?.cpu.sockets?.[0]?.name ?? ""],
					[t("Threads"), String(host?.cpu.total ?? "")],
					[
						t("Memory"),
						host
							? t("{used} of {total}", {
									used: formatBytes(host.memory.used),
									total: formatBytes(host.memory.total),
								})
							: "",
					],
				]),
			},
		],
		[
			{
				title: "Instance drivers",
				rows: instances.map(([name, version]) => [driver(name), version]),
			},
			{
				title: "Storage drivers",
				rows: (storage ?? []).map((item) => [
					driver(item.name),
					item.version || t("None"),
				]),
			},
			{
				title: "API",
				rows: facts([
					[t("Extensions"), String(data?.api_extensions?.length ?? "")],
					[
						t("Endpoints"),
						data?.endpoints?.length === 0 ? t("None") : (data?.endpoints ?? []),
					],
				]),
			},
		],
	];

	return (
		<Groups>
			{groups.map((column) => (
				<div key={column[0]?.title} className="min-w-0 space-y-8">
					{/* A restricted certificate cannot read everything: what is unknown is left out. */}
					{column
						.filter((group) => group.rows.length)
						.map((group) => (
							<Group key={group.title} title={t(group.title)}>
								{group.rows.map(([label, value]) => (
									<Row key={label} label={label}>
										{data ? (
											[value].flat().map((item) => (
												<span key={item} className="block">
													{item}
												</span>
											))
										) : (
											<Skeleton className="h-3.5 w-24" />
										)}
									</Row>
								))}
							</Group>
						))}
				</div>
			))}
		</Groups>
	);
}

export const serverTabs = ["summary", "configuration", "history"] as const;
export type ServerTab = (typeof serverTabs)[number];

const views: { tab: ServerTab; label: string }[] = [
	{ tab: "summary", label: "Summary" },
	{ tab: "configuration", label: "Configuration" },
	{ tab: "history", label: "History and logs" },
];

export function ServerPage({ tab }: { tab?: ServerTab }) {
	const t = useT();
	const { data, error, refresh } = useResource(read);
	const loading = !data && !error;
	const current = tab ?? "summary";
	const ask = useAnswer();
	const shown = views.filter(({ tab }) => reach(ask, "/settings", { tab }));
	return (
		<>
			<PageHeader title={t("Server")}>
				<RefreshButton onRefresh={refresh} />
			</PageHeader>
			<div className="space-y-4">
				{shown.length > 1 && (
					<nav aria-label={t("Server")} className="tabs">
						{shown.map((view) => (
							<Link
								key={view.tab}
								to="/settings"
								search={view.tab === "summary" ? {} : { tab: view.tab }}
								replace
								activeProps={{}}
								aria-current={current === view.tab ? "page" : undefined}
								className={`tab ${current === view.tab ? "active" : ""}`}
							>
								{t(view.label)}
							</Link>
						))}
					</nav>
				)}
				{error && (
					<LoadError
						message={error}
						stale={!!data}
						quiet={!!data || current === "history"}
						onRetry={refresh}
					>
						{t("The server could not be read.")}
					</LoadError>
				)}
				{current === "summary" && (data || loading) && <Summary data={data} />}
				{current === "configuration" &&
					(data ? (
						<ReadOnly when={!ask("server.edit")}>
							<ServerConfig
								key={data.etag ?? ""}
								config={data.config ?? {}}
								etag={data.etag ?? ""}
								onReload={refresh}
							/>
						</ReadOnly>
					) : (
						loading && (
							<div className="space-y-3">
								<Skeleton className="h-20 w-full rounded-xl" />
								<Skeleton className="h-14 w-full rounded-xl" />
							</div>
						)
					))}
				{current === "history" && <History />}
			</div>
		</>
	);
}
