// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { Link } from "@tanstack/react-router";
import { History } from "@/activity/history.tsx";
import { useT } from "@/i18n";
import { PageHeader } from "@/layout/page-header";
import { type HostResources, readResources, request } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import { LoadError, RefreshButton, Unreadable } from "@/monitoring/panels";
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
			<div className="space-y-4">
				<nav aria-label={t("Server")} className="tabs">
					{views.map((view) => (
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
				{error && (
					<LoadError message={error} stale={!!data} onRetry={refresh} />
				)}
				{error && !data && current !== "history" && (
					<Unreadable onRetry={refresh}>
						{t("The server could not be read.")}
					</Unreadable>
				)}
				{current === "summary" && (data || loading) && (
					<dl className="card grid gap-x-6 gap-y-0 px-4 text-sm lg:grid-cols-3 lg:gap-y-5 lg:py-5">
						{/* A restricted certificate cannot read everything: what is unknown is left out. */}
						{facts
							.filter(([, value]) => loading || value)
							.map(([label, value]) => (
								<div
									key={label}
									className="min-w-0 border-b py-3 last:border-b-0 lg:border-b-0 lg:py-0"
								>
									<dt className="text-[13px] text-muted-foreground">
										{t(label)}
									</dt>
									<dd className="mt-1 break-words">
										{loading ? <Skeleton className="h-3.5 w-24" /> : value}
									</dd>
								</div>
							))}
					</dl>
				)}
				{current === "configuration" &&
					(data ? (
						<ServerConfig
							key={data.etag ?? ""}
							config={data.config ?? {}}
							etag={data.etag ?? ""}
							onReload={refresh}
						/>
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
