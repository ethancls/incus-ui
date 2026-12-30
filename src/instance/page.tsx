// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { translate, useT } from "@/i18n";
import { Hint } from "@/layout/controls";
import { ContainersIcon, MachineIcon, NewWindowIcon } from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
import {
	LoadError,
	RefreshButton,
	Status,
	statusTone,
} from "@/monitoring/panels";
import { UsageControls } from "@/monitoring/usage-controls";
import { Actions } from "./actions.tsx";
import { type InstanceId, readInstance } from "./api.ts";
import { SftpConnectionButton } from "./connections.tsx";
import { InstanceContext } from "./context.ts";
import { Lines } from "./ui.tsx";
import { RefreshSignal, useLoad } from "./use-load.ts";

const tabs = [
	["", "Overview"],
	["/terminal", "Terminal"],
	["/console", "Console"],
	["/snapshots", "Snapshots"],
	["/backups", "Backups"],
	["/files", "Files"],
	["/logs", "Logs"],
	["/configuration", "Configuration"],
	["/advanced", "Advanced"],
	["/access", "Access"],
] as const;

export function InstancePage({ project, name }: InstanceId) {
	const t = useT();
	const key = `${project}/${name}`;
	const { data, error, refresh } = useLoad(
		key,
		(signal) => readInstance({ project, name }, signal),
		5000,
	);
	const [failure, setFailure] = useState<string>();
	const [pending, setPending] = useState<string>();
	const [turn, setTurn] = useState(0);
	const { pathname } = useLocation();
	const session = pathname.endsWith("/terminal")
		? "terminal"
		: pathname.endsWith("/console")
			? "console"
			: undefined;
	// The other tabs add a segment after the project and the name.
	const overview = pathname.split("/").filter(Boolean).length === 3;
	const Icon = data?.type === "virtual-machine" ? MachineIcon : ContainersIcon;
	const navigate = useNavigate();
	const tabList = useRef<HTMLElement>(null);
	// The open tab stays in view where the row scrolls.
	useEffect(() => {
		tabList.current
			?.querySelector(`a[href$="${pathname.replace(/\/$/, "")}"]`)
			?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
	}, [pathname]);
	return (
		<>
			<PageHeader title={name}>
				<RefreshButton
					onRefresh={() => {
						setTurn(turn + 1);
						refresh();
					}}
				/>
			</PageHeader>
			<div className="space-y-5 sm:px-2">
				{error && (
					<LoadError message={error} stale={!!data} onRetry={refresh} />
				)}
				<div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
					{data ? (
						<p className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
							<span className="flex items-center gap-2">
								<Icon
									className={`size-4 ${statusTone(pending ? "" : data.status)}`}
								/>
								<Status status={data.status} busy={!!pending}>
									{pending ? translate(pending) : undefined}
								</Status>
							</span>
							<span>
								{data.type === "container"
									? t("Container")
									: t("Virtual machine")}
							</span>
							<span>{project}</span>
						</p>
					) : (
						!error && <Skeleton className="h-4 w-56" />
					)}
					{data && (
						<div className="flex flex-wrap items-center gap-2">
							{session && (
								<Hint text={t("Open in a new window")}>
									<Link
										to={`/session/${session}/$project/$name`}
										params={{ project, name }}
										target="_blank"
										rel="noopener"
										aria-label={t("Open in a new window")}
										className="control px-2!"
									>
										<NewWindowIcon className="size-4 text-primary" />
										<span className="max-sm:hidden">{t("New window")}</span>
									</Link>
								</Hint>
							)}
							<SftpConnectionButton instance={data} />
							<Actions
								instance={data}
								pending={pending}
								onPending={setPending}
								refresh={refresh}
								onFailure={setFailure}
								onMoved={(target) =>
									void navigate({
										to: "/instances/$project/$name",
										params: target,
										replace: true,
									})
								}
								onDeleted={() => void navigate({ to: "/instances" })}
							/>
						</div>
					)}
				</div>
				{failure && (
					<div
						role="alert"
						className="flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
					>
						<p className="min-w-0 break-words">{failure}</p>
						<button
							type="button"
							className="row shrink-0 px-2 text-muted-foreground"
							onClick={() => setFailure(undefined)}
						>
							{t("Dismiss")}
						</button>
					</div>
				)}
				<div className="flex flex-wrap items-start gap-x-6 gap-y-3 md:flex-nowrap">
					<nav
						ref={tabList}
						aria-label={t("Instance")}
						className="tabs min-w-0 max-md:basis-full"
					>
						{tabs.map(([path, label]) => (
							<Link
								key={label}
								to={`/instances/$project/$name${path}`}
								params={{ project, name }}
								activeOptions={{ exact: true, includeSearch: false }}
								className="tab"
							>
								{t(label)}
							</Link>
						))}
					</nav>
					{overview && (
						<UsageControls
							page="instance"
							className="ml-auto shrink-0 md:-mt-1.5 md:pointer-coarse:-mt-3"
						/>
					)}
				</div>
				{data ? (
					<InstanceContext value={{ instance: data, refresh }}>
						<RefreshSignal value={turn}>
							<div key={key + pathname} className="enter">
								<Outlet />
							</div>
						</RefreshSignal>
					</InstanceContext>
				) : (
					!error && <Lines />
				)}
			</div>
		</>
	);
}
