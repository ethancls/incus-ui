// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { formatDateTime, useT } from "@/i18n";
import { ConfirmDialog, Drawer } from "@/layout/controls";
import { SearchField } from "@/layout/data-table";
import { ActivityIcon, FreezeIcon, InfoIcon, StartIcon } from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
import { BusyLabel } from "@/layout/spinner";
import { Empty, LoadError, RefreshButton } from "@/monitoring/panels";
import { useResource } from "@/resources/use-resource";
import { useProjectScope } from "../../shared/state/src/index.ts";
import {
	acknowledgeWarning,
	deleteWarning,
	readCertificateNames,
	readWarnings,
	type Warning,
} from "./api.ts";
import { EntryDetail, useNow } from "./detail.tsx";
import { buildEntries, type Entry, targets } from "./entries.ts";
import { History } from "./history.tsx";
import {
	useLogsKept,
	usePastEvents,
	usePastOperations,
} from "./past-events.ts";
import { actor } from "./sentence.tsx";
import {
	isRunning,
	type LiveEvent,
	type StreamSnapshot,
	useActivity,
	useLogs,
} from "./stream.ts";
import { Timeline } from "./timeline.tsx";

export const activityTabs = [
	"operations",
	"events",
	"warnings",
	"history",
] as const;
export type ActivityTab = (typeof activityTabs)[number];

const views: { tab?: ActivityTab; label: string }[] = [
	{ label: "All" },
	{ tab: "operations", label: "Operations" },
	{ tab: "events", label: "Events" },
	{ tab: "warnings", label: "Warnings" },
	{ tab: "history", label: "History" },
];

const toggle =
	"row inline-flex h-9 items-center gap-2 px-3 text-sm text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 pointer-coarse:h-11";

const PAGE = 100;

const wide = () => window.matchMedia?.("(min-width: 1024px)");

/** Whether there is room for the details beside the timeline. */
const useWide = () =>
	useSyncExternalStore(
		(listener) => {
			const query = wide();
			query?.addEventListener("change", listener);
			return () => query?.removeEventListener("change", listener);
		},
		() => !!wide()?.matches,
	);

function searchText(entry: Entry, names: Record<string, string>) {
	const parts =
		entry.kind === "operation"
			? [
					entry.operation.description,
					entry.operation.status,
					entry.operation.err,
					actor(entry.requestor, names),
					...targets(entry.operation),
					...entry.events.map(({ message }) => message),
				]
			: entry.kind === "warning"
				? [
						entry.warning.type,
						entry.warning.last_message,
						entry.warning.severity,
						entry.warning.status,
						entry.warning.entity_url,
					]
				: [
						entry.event.message,
						entry.event.source,
						entry.event.level,
						actor(entry.event.requestor, names),
					];
	return [...parts, entry.project].join(" ").toLowerCase();
}

/** What was kept, up to the last connection, then what it brought since. */
const joined = (
	{ events, opened }: Pick<StreamSnapshot, "events" | "opened">,
	past: LiveEvent[] | undefined,
) =>
	past
		? [...events.filter(({ id }) => id >= (opened?.id ?? 0)), ...past]
		: events;

export function Activity({ tab }: { tab?: ActivityTab }) {
	const t = useT();
	const {
		operations,
		events,
		connected,
		since,
		opened,
		error,
		refresh,
		watch,
	} = useActivity();
	const kept = useLogsKept();
	const warnings = useResource(
		useCallback((_: unknown, signal: AbortSignal) => readWarnings(signal), []),
	);
	const { scope } = useProjectScope();
	const [serverLogs, setServerLogs] = useState(false);
	const [debug, setDebug] = useState(false);
	const logs = useLogs(tab === "events" && serverLogs);
	const [search, setSearch] = useState("");
	const [failedOnly, setFailedOnly] = useState(false);
	const [paused, setPaused] = useState<Entry[]>();
	const [limit, setLimit] = useState(PAGE);
	const [selected, setSelected] = useState<Entry>();
	const [drawer, setDrawer] = useState(false);
	const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
	const [doomed, setDoomed] = useState<Warning[]>();
	const [failures, setFailures] = useState<string[]>([]);
	const [names, setNames] = useState<Record<string, string>>({});
	const beside = useWide();
	const now = useNow(!!operations?.some(isRunning));
	useEffect(() => {
		// Restricted callers cannot list certificates; the fingerprint then stays.
		readCertificateNames().then(setNames, () => {});
	}, []);
	const showsOperations = !tab || tab === "operations";
	useEffect(() => {
		if (showsOperations) return watch();
	}, [watch, showsOperations]);

	const project = scope.allProjects ? undefined : scope.project;
	const pastChanges = usePastEvents(
		"lifecycle",
		!!kept && (!tab || tab === "events"),
		opened?.time,
		project,
	);
	const pastLogs = usePastEvents(
		"logging",
		!!kept && tab === "events" && serverLogs,
		logs.opened?.time,
		undefined,
	);
	const pastOps = usePastOperations(
		!!kept && (!tab || tab === "operations"),
		opened?.time,
	);
	const pasts = [pastChanges, pastLogs, pastOps];
	const pastMore = pasts.some((past) => past.more);
	const pastBusy = pasts.some((past) => past.busy);

	// What Incus still holds and what the collector copied may name one operation.
	const everyOperation = [...(operations ?? [])];
	const knownOperations = new Set(everyOperation.map(({ id }) => id));
	for (const operation of pastOps.items ?? []) {
		if (knownOperations.has(operation.id)) continue;
		knownOperations.add(operation.id);
		everyOperation.push(operation);
	}

	const live = buildEntries({
		operations: everyOperation,
		events: joined({ events, opened }, pastChanges.items),
		logs: joined(logs, pastLogs.items),
		warnings: warnings.data,
	}).filter(
		(entry) =>
			(scope.allProjects ||
				!entry.project ||
				entry.project === scope.project) &&
			(debug || entry.kind !== "log" || entry.event.level !== "debug"),
	);
	const inView = (paused ?? live).filter(({ kind }) =>
		tab === "operations"
			? kind === "operation"
			: tab === "events"
				? kind === "change" || kind === "log"
				: tab === "warnings"
					? kind === "warning"
					: true,
	);
	const failedCount = inView.filter(({ state }) => state === "failed").length;
	const term = search.trim().toLowerCase();
	const matching = inView.filter(
		(entry) =>
			(!failedOnly || entry.state === "failed") &&
			(!term || searchText(entry, names).includes(term)),
	);
	const shown = matching.slice(0, limit);
	// The chosen entry is followed by its key, and kept as last seen if it leaves.
	const current =
		selected && (live.find(({ key }) => key === selected.key) ?? selected);
	const first = shown[0];
	useEffect(() => {
		if (beside && !selected && first) setSelected(first);
	}, [beside, selected, first]);

	const loading =
		tab === "warnings"
			? !warnings.data && !warnings.error
			: tab !== "events" && !operations;
	const counts: Partial<Record<ActivityTab, number>> = {
		operations: operations?.filter(isRunning).length,
		warnings: warnings.data?.filter(({ status }) => status === "new").length,
	};
	const reload = () => {
		void refresh();
		warnings.refresh();
	};
	const apply = async (
		list: Warning[],
		action: (uuid: string) => Promise<void>,
	) => {
		setFailures([]);
		await Promise.all(
			list.map(async (warning) => {
				try {
					await action(warning.uuid);
				} catch (cause) {
					setFailures((previous) => [
						...previous,
						t("{type}: {value}", {
							type: warning.type,
							value: cause instanceof Error ? cause.message : String(cause),
						}),
					]);
				}
			}),
		);
		setChosen(new Set());
		warnings.refresh();
	};
	const ticked = shown.flatMap((entry) =>
		entry.kind === "warning" && chosen.has(entry.warning.uuid)
			? [entry.warning]
			: [],
	);
	const unread = ticked.filter(({ status }) => status === "new");
	const detail = current && (
		<EntryDetail
			entry={current}
			names={names}
			onChanged={reload}
			onDelete={() => {
				if (current.kind === "warning") setDoomed([current.warning]);
			}}
		/>
	);
	const PauseIcon = paused ? StartIcon : FreezeIcon;

	return (
		<>
			<PageHeader title={t("Activity")}>
				<RefreshButton onRefresh={reload} />
			</PageHeader>
			<div className="space-y-4">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<nav aria-label={t("Activity")} className="tabs">
						{views.map((view) => (
							<Link
								key={view.label}
								to="/activity"
								search={view.tab ? { tab: view.tab } : {}}
								replace
								onClick={() => {
									setLimit(PAGE);
									setPaused(undefined);
									setFailedOnly(false);
									setSelected(undefined);
									setChosen(new Set());
								}}
								aria-current={tab === view.tab ? "page" : undefined}
								className={`tab ${tab === view.tab ? "active" : ""}`}
								activeProps={{}}
							>
								{t(view.label)}
								{view.tab && !!counts[view.tab] && (
									<span className="ml-1.5 text-muted-foreground tabular-nums">
										{counts[view.tab]}
									</span>
								)}
							</Link>
						))}
					</nav>
					{tab !== "history" && (
						<SearchField
							label={t("Search activity")}
							value={search}
							onChange={setSearch}
						/>
					)}
				</div>
				{tab === "history" ? (
					<History />
				) : (
					<>
						{error && (
							<LoadError
								message={error}
								stale={!!operations}
								onRetry={refresh}
							/>
						)}
						{warnings.error && (
							<LoadError
								message={warnings.error}
								stale={!!warnings.data}
								onRetry={warnings.refresh}
							/>
						)}
						{pasts.map(
							(past, index) =>
								past.error && (
									<LoadError
										key={["changes", "logs", "operations"][index]}
										message={past.error}
										stale
										onRetry={past.load}
									/>
								),
						)}
						{failures.length > 0 && (
							<div role="alert" className="rounded-xl border px-4 py-3 text-sm">
								{failures.map((failure) => (
									<p key={failure}>{failure}</p>
								))}
							</div>
						)}
						<div className="flex flex-wrap items-center gap-1">
							<button
								type="button"
								aria-pressed={failedOnly}
								onClick={() => setFailedOnly(!failedOnly)}
								className={toggle}
							>
								{t("Failures only")}
								{failedCount > 0 && (
									<span className="text-destructive tabular-nums">
										{failedCount}
									</span>
								)}
							</button>
							<button
								type="button"
								aria-pressed={!!paused}
								onClick={() => setPaused(paused ? undefined : live)}
								className={toggle}
							>
								<PauseIcon className="size-4 text-primary" />
								{paused ? t("Resume") : t("Pause")}
							</button>
							{tab === "events" && (
								<button
									type="button"
									aria-pressed={serverLogs}
									onClick={() => setServerLogs(!serverLogs)}
									className={toggle}
								>
									{t("Server logs")}
								</button>
							)}
							{tab === "events" && serverLogs && (
								<button
									type="button"
									aria-pressed={debug}
									onClick={() => setDebug(!debug)}
									className={toggle}
								>
									{t("Debug")}
								</button>
							)}
						</div>
						{tab !== "warnings" && kept ? (
							!connected &&
							since && (
								<p className="text-[13px] leading-5 text-muted-foreground">
									{t("Reconnecting")}
								</p>
							)
						) : (
							<p className="flex items-start gap-2 text-[13px] leading-5 text-muted-foreground empty:hidden">
								{(tab === "warnings" || kept === false) && (
									<>
										<InfoIcon className="mt-0.5 size-4 shrink-0" />
										<span>
											{tab === "warnings"
												? t("Incus keeps warnings until someone deletes them.")
												: t(
														"Incus keeps no activity log: this shows what this browser has received since {time}, plus the operations and warnings Incus still holds.",
														{
															time: since
																? formatDateTime(since, {
																		dateStyle: "medium",
																		timeStyle: "short",
																	})
																: "…",
														},
													)}
											{!connected && since && !kept && (
												<strong className="font-medium text-foreground">
													{" "}
													{t(
														"Reconnecting; what happens meanwhile is not recorded.",
													)}
												</strong>
											)}
										</span>
									</>
								)}
							</p>
						)}
						{ticked.length > 0 && (
							<div className="flex flex-wrap items-center gap-2 text-sm">
								<span className="tabular-nums">
									{t("{count} selected", { count: ticked.length })}
								</span>
								<button
									type="button"
									className="control pointer-coarse:h-11 disabled:opacity-50"
									disabled={!unread.length}
									onClick={() => void apply(unread, acknowledgeWarning)}
								>
									{t("Acknowledge")}
								</button>
								<button
									type="button"
									className="control pointer-coarse:h-11"
									onClick={() => setDoomed(ticked)}
								>
									{t("Delete")}
								</button>
							</div>
						)}
						<div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(17rem,24rem)] lg:items-start lg:gap-6">
							<div className="min-w-0">
								{loading && !shown.length ? (
									<output
										aria-label={t("Loading")}
										className="block space-y-6 py-3"
									>
										{["w-3/5", "w-4/5", "w-1/2", "w-2/3"].map((width) => (
											<span key={width} className="flex items-center gap-3">
												<Skeleton className="size-5 shrink-0 rounded-full" />
												<Skeleton className={`h-4 ${width}`} />
											</span>
										))}
									</output>
								) : !shown.length ? (
									<Empty icon={ActivityIcon}>
										{term || failedOnly
											? t("Nothing matches")
											: tab === "warnings"
												? t("No warnings")
												: tab === "operations"
													? t("No recent operations")
													: t("Waiting for events")}
									</Empty>
								) : (
									<Timeline
										entries={shown}
										names={names}
										selected={current?.key}
										onSelect={(entry) => {
											setSelected(entry);
											setDrawer(true);
										}}
										allProjects={!!scope.allProjects}
										now={now}
										chosen={tab === "warnings" ? chosen : undefined}
										onChoose={(uuid, on) => {
											const next = new Set(chosen);
											if (on) next.add(uuid);
											else next.delete(uuid);
											setChosen(next);
										}}
										onChanged={reload}
										onError={(failure) => setFailures(failure ? [failure] : [])}
									/>
								)}
								{(matching.length > shown.length || pastMore) && (
									<button
										type="button"
										className="control mt-3 pointer-coarse:h-11"
										disabled={pastBusy}
										aria-busy={pastBusy}
										onClick={() => {
											setLimit(limit + PAGE);
											if (matching.length < limit + PAGE)
												for (const past of pasts) if (past.more) past.load();
										}}
									>
										<BusyLabel busy={pastBusy}>{t("Show older")}</BusyLabel>
									</button>
								)}
							</div>
							{beside && (
								<aside
									aria-label={t("Details")}
									className="card sticky top-0 max-h-[calc(100svh-var(--announcement-h,0px)-6rem)] overflow-y-auto p-4"
								>
									{detail || (
										<p className="text-sm text-muted-foreground">
											{t("Choose an entry to see its details.")}
										</p>
									)}
								</aside>
							)}
						</div>
					</>
				)}
			</div>
			<Drawer
				title={t("Details")}
				open={!beside && drawer && !!current}
				onClose={() => setDrawer(false)}
			>
				{detail}
			</Drawer>
			{doomed && (
				<ConfirmDialog
					title={
						doomed.length === 1
							? t("Delete {value}?", { value: doomed[0].type })
							: t("Delete {length} items?", { length: doomed.length })
					}
					submit={t("Delete")}
					onClose={() => setDoomed(undefined)}
					onConfirm={() => {
						const list = doomed;
						if (list.some(({ uuid }) => current?.key === `warning:${uuid}`)) {
							setSelected(undefined);
							setDrawer(false);
						}
						return apply(list, deleteWarning);
					}}
				>
					{doomed.length > 1 && (
						<ul className="mb-3 max-h-40 overflow-y-auto text-muted-foreground">
							{doomed.map(({ type }, index) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: names repeat and never reorder.
								<li key={index} className="break-all">
									{type}
								</li>
							))}
						</ul>
					)}
					<p className="text-muted-foreground">{t("This cannot be undone.")}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
