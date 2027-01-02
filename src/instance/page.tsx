// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useAnswer } from "@/auth/rights";
import { translate, useT } from "@/i18n";
import { Hint, Segmented } from "@/layout/controls";
import { NewWindowIcon } from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
import { reach } from "@/layout/reach";
import { LoadError, RefreshButton, Status, Tag } from "@/monitoring/panels";
import { UsageControls } from "@/monitoring/usage-controls";
import { Actions } from "./actions.tsx";
import { type InstanceId, readInstance } from "./api.ts";
import { InstanceContext } from "./context.ts";
import { FailureBanner } from "./failure.tsx";
import { endSession } from "./live-sessions.ts";
import { Lines } from "./ui.tsx";
import { RefreshSignal, useLoad } from "./use-load.ts";

const tabs = [
	["", "Overview"],
	["/terminal", "Terminal"],
	["/backups", "Backups"],
	["/files", "Files"],
	["/logs", "Logs"],
	["/configuration", "Configuration"],
] as const;

export function InstancePage({ project, name }: InstanceId) {
	const t = useT();
	const key = `${project}/${name}`;
	const { data, error, refresh } = useLoad(
		key,
		(signal) => readInstance({ project, name }, signal),
		5000,
	);
	const [told, setTold] = useState<string>();
	const [pending, setPending] = useState<string>();
	const [turn, setTurn] = useState(0);
	const { pathname, search } = useLocation();
	const inTerminal = pathname.endsWith("/terminal");
	const session =
		(search as { view?: string }).view === "console" ? "console" : "terminal";
	// The other tabs add a segment after the project and the name.
	const overview = pathname.split("/").filter(Boolean).length === 3;
	/** What fills the page down to its bottom, instead of making it longer. */
	const inFile =
		pathname.endsWith("/files") &&
		(search as { file?: string }).file !== undefined;
	const fills = inTerminal || inFile;
	const navigate = useNavigate();
	const ask = useAnswer();
	const open = (path: string, view?: string) =>
		reach(
			ask,
			`/instances/${encodeURIComponent(project)}/${encodeURIComponent(name)}${path}`,
			{ view },
		) === true;
	const shells = open("/terminal") && open("/terminal", "console");
	const tabList = useRef<HTMLElement>(null);
	// The open tab stays in view where the row scrolls.
	useEffect(() => {
		const reveal = () =>
			tabList.current
				?.querySelector(`a[href$="${pathname.replace(/\/$/, "")}"]`)
				?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
		reveal();
		const frame = requestAnimationFrame(reveal);
		let active = true;
		void document.fonts?.ready.then(() => {
			if (active) reveal();
		});
		return () => {
			active = false;
			cancelAnimationFrame(frame);
		};
	}, [pathname]);
	const status = data ? (
		<span className="inline-flex items-center gap-2">
			<Status pill status={data.status} busy={!!pending}>
				{pending ? translate(pending) : undefined}
			</Status>
			{data.ephemeral && <Tag>{t("Ephemeral")}</Tag>}
		</span>
	) : (
		!error && <Skeleton className="h-7 w-24 rounded-full" />
	);
	const actions = data && (
		<>
			{inTerminal && (
				<Hint text={t("Open in a new window")}>
					<Link
						to={`/session/${session}/$project/$name`}
						params={{ project, name }}
						target="_blank"
						rel="noopener"
						aria-label={t("Open in a new window")}
						className="control"
						onClick={() => {
							// Incus gives the console to one place at a time.
							if (session === "console") endSession("console", data);
						}}
					>
						<NewWindowIcon className="size-4 text-primary" />
						<span className="max-sm:hidden">{t("New window")}</span>
					</Link>
				</Hint>
			)}
			<Actions
				instance={data}
				pending={pending}
				onPending={setPending}
				refresh={refresh}
				onFailure={setTold}
				onMoved={(target) =>
					void navigate({
						to: "/instances/$project/$name",
						params: target,
						replace: true,
					})
				}
				onDeleted={() => void navigate({ to: "/instances" })}
			/>
		</>
	);
	return (
		<>
			<PageHeader
				title={name}
				trail={
					data && [
						data.type === "container"
							? { title: "Containers", to: "/instances/containers" }
							: {
									title: "Virtual machines",
									to: "/instances/virtual-machines",
								},
					]
				}
				status={<span className="ml-1 shrink-0 max-lg:hidden">{status}</span>}
			>
				<RefreshButton
					onRefresh={() => {
						setTurn(turn + 1);
						refresh();
					}}
				/>
				{/* The names of the actions wait for a wide window; their hints stay. */}
				<div className="flex items-center gap-2 max-lg:hidden [&_.control>span]:max-2xl:hidden">
					{actions}
				</div>
			</PageHeader>
			<div
				className={
					fills
						? `fill-page flex min-h-0 flex-1 flex-col ${inFile ? "gap-3 lg:gap-5" : "gap-5"}`
						: "space-y-5"
				}
			>
				{error && (
					<LoadError message={error} stale={!!data} onRetry={refresh} />
				)}
				{/* On a phone an open file takes the page, and its back button leads here. */}
				<div
					className={`flex min-h-8 flex-wrap items-center justify-between gap-3 text-sm lg:hidden ${inFile ? "max-md:hidden" : ""}`}
				>
					{status}
					<div className="flex flex-wrap items-center gap-2">{actions}</div>
				</div>
				{data && (
					<FailureBanner
						instance={data}
						pending={pending}
						onPending={setPending}
						refresh={refresh}
						told={told}
						onTold={setTold}
					/>
				)}
				<div
					className={`flex flex-wrap items-center gap-x-6 gap-y-3 ${inFile ? "max-md:hidden" : ""}`}
				>
					<nav
						ref={tabList}
						aria-label={t("Instance")}
						className="tabs shrink-0"
					>
						{tabs
							.filter(([path]) => open(path))
							.map(([path, label]) => (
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
					{inTerminal && shells && (
						<Segmented
							label={t("Session")}
							value={session}
							onChange={(next) =>
								void navigate({
									to: "/instances/$project/$name/terminal",
									params: { project, name },
									search: next === "console" ? { view: "console" } : {},
									replace: true,
								})
							}
							choices={[
								{ value: "terminal", label: t("Shell") },
								{ value: "console", label: t("Console") },
							]}
							className="mt-0! ml-auto w-44 shrink-0 pointer-coarse:[&_.segmented-item]:h-10"
						/>
					)}
					{overview && (
						<UsageControls
							page="instance"
							className="ml-auto shrink-0 max-sm:w-full max-sm:justify-between"
						/>
					)}
				</div>
				{data ? (
					<InstanceContext value={{ instance: data, refresh }}>
						<RefreshSignal value={turn}>
							<div
								key={key + pathname}
								className={
									fills ? "enter flex min-h-0 flex-1 flex-col" : "enter"
								}
							>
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
