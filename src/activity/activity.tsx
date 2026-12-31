// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { formatDateTime, useT } from "@/i18n";
import { ConfirmDialog, Drawer } from "@/layout/controls";
import { ActivityIcon, ErrorIcon } from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
import { SelectionAction, SelectionBar } from "@/layout/selection-bar";
import { BusyLabel } from "@/layout/spinner";
import { Empty, LoadError, RefreshButton } from "@/monitoring/panels";
import { longRanges, timeRanges } from "@/monitoring/usage-bars";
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
import { Timeline, TimelineSkeleton } from "./timeline.tsx";
import { type Filter, Toolbar } from "./toolbar.tsx";

export const activityTabs = [
	"operations",
	"events",
	"warnings",
	"logs",
] as const;
export type ActivityTab = (typeof activityTabs)[number];

const views: { value: ActivityTab | "all"; label: string }[] = [
	{ value: "all", label: "All activity" },
	{ value: "operations", label: "Operations" },
	{ value: "events", label: "Events" },
	{ value: "warnings", label: "Warnings" },
	{ value: "logs", label: "Server logs" },
];

const ANY = "any";

const operationStates = [
	{ value: ANY, label: "Any state" },
	{ value: "running", label: "Running" },
	{ value: "failed", label: "Failed" },
	{ value: "done", label: "Succeeded" },
	{ value: "cancelled", label: "Cancelled" },
];

/** What each kind of entry can be sorted out by; events have no state. */
const states: Record<
	ActivityTab | "all",
	{ label: string; options: { value: string; label: string }[] } | undefined
> = {
	all: { label: "State", options: operationStates },
	operations: { label: "State", options: operationStates },
	events: undefined,
	warnings: {
		label: "State",
		options: [
			{ value: ANY, label: "Any state" },
			{ value: "new", label: "New" },
			{ value: "acknowledged", label: "Acknowledged" },
			{ value: "resolved", label: "Resolved" },
		],
	},
	logs: {
		label: "Level",
		options: [
			{ value: ANY, label: "Without debug" },
			{ value: "debug", label: "With debug" },
			{ value: "failed", label: "Errors only" },
		],
	},
};

function inState(entry: Entry, state: string) {
	if (entry.kind === "log")
		return state === "failed"
			? entry.state === "failed"
			: state === "debug" || entry.event.level !== "debug";
	if (state === ANY) return true;
	if (entry.kind === "warning") return entry.warning.status === state;
	return entry.kind === "operation" && entry.state === state;
}

const periods = [
	{ value: ANY, label: "Any time" },
	...[...timeRanges.slice(1), ...longRanges].map(({ label, title }) => ({
		value: label as string,
		label: title as string,
		short: label as string,
	})),
];
const lengths = new Map<string, number>(
	[...timeRanges, ...longRanges].map(({ label, width, count }) => [
		label,
		width * count,
	]),
);

const PAGE = 100;

const wide = () => window.matchMedia?.("(min-width: 1152px)");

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
	const navigate = useNavigate();
	const [historyOpen, setHistoryOpen] = useState(false);
	const [round, setRound] = useState(0);
	const kept = useLogsKept(round);
	const warnings = useResource(
		useCallback((_: unknown, signal: AbortSignal) => readWarnings(signal), []),
	);
	const { scope } = useProjectScope();
	const logs = useLogs(tab === "logs");
	const [search, setSearch] = useState("");
	const [state, setState] = useState(ANY);
	const [period, setPeriod] = useState(ANY);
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
		!!kept && tab === "logs",
		logs.opened?.time,
		undefined,
	);
	const pastOps = usePastOperations(
		!!kept && (!tab || tab === "operations"),
		opened?.time,
	);
	const pasts = [pastChanges, pastLogs, pastOps];
	const length = lengths.get(period);
	const from = length ? Date.now() - length : 0;
	const reached = [
		pastChanges.items?.at(-1)?.time,
		pastLogs.items?.at(-1)?.time,
		Date.parse(pastOps.items?.at(-1)?.updated_at ?? ""),
	];
	// Nothing older is read once the chosen period is covered.
	const pastMore = pasts.some(
		(past, index) => past.more && (reached[index] || Date.now()) > from,
	);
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
			scope.allProjects || !entry.project || entry.project === scope.project,
	);
	const viewed = ({ kind }: Entry) =>
		tab === "operations"
			? kind === "operation"
			: tab === "events"
				? kind === "change"
				: tab === "warnings"
					? kind === "warning"
					: tab === "logs"
						? kind === "log"
						: kind !== "log";
	const inView = (paused ?? live).filter(viewed);
	const held = new Set(paused?.map(({ key }) => key));
	const waiting = paused
		? live.filter((entry) => viewed(entry) && !held.has(entry.key)).length
		: 0;
	const term = search.trim().toLowerCase();
	const matching = inView.filter(
		(entry) =>
			entry.time >= from &&
			inState(entry, state) &&
			(!term || searchText(entry, names).includes(term)),
	);
	const shown = matching.slice(0, limit);
	// The chosen entry is followed by its key, and kept as last seen if it leaves.
	// Until one is chosen, the details follow the newest.
	const current = selected
		? (live.find(({ key }) => key === selected.key) ?? selected)
		: beside
			? shown[0]
			: undefined;

	const loading =
		tab === "warnings"
			? !warnings.data && !warnings.error
			: ((!tab || tab === "operations") && !operations) ||
				kept === undefined ||
				(pastBusy && !pasts.some(({ items }) => items));
	const unread =
		warnings.data?.filter(({ status }) => status === "new").length ?? 0;
	const running = operations?.filter(isRunning).length ?? 0;
	const failure =
		tab === "warnings"
			? warnings.error
			: (tab !== "logs" && error) || pasts.some((past) => past.error);
	const show = (next: string) => {
		setLimit(PAGE);
		setPaused(undefined);
		setState(ANY);
		setSelected(undefined);
		setChosen(new Set());
		void navigate({
			to: "/activity",
			search: next === "all" ? {} : { tab: next as ActivityTab },
			replace: true,
		});
	};
	const sorted = states[tab ?? "all"];
	const filters: Filter[] = [
		{
			label: "Show",
			value: tab ?? "all",
			neutral: "all",
			options: views.map((view) => ({
				...view,
				detail:
					view.value === "warnings" && unread
						? String(unread)
						: view.value === "operations" && running
							? String(running)
							: undefined,
			})),
			onChange: show,
		},
		...(sorted
			? [{ ...sorted, value: state, neutral: ANY, onChange: setState }]
			: []),
		{
			label: "Period",
			value: period,
			neutral: ANY,
			options: periods,
			onChange: setPeriod,
		},
	];
	const filtered = !!term || state !== ANY || period !== ANY;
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
	const fresh = ticked.filter(({ status }) => status === "new");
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
	const loadOlder = () => {
		setLimit(limit + PAGE);
		if (matching.length < limit + PAGE)
			for (const past of pasts) if (past.more) past.load();
	};
	const older = (matching.length > shown.length || pastMore) && (
		<button
			type="button"
			className="control pointer-coarse:h-11"
			disabled={pastBusy}
			aria-busy={pastBusy}
			onClick={loadOlder}
		>
			<BusyLabel busy={pastBusy}>{t("Show older")}</BusyLabel>
		</button>
	);
	const enable = kept === false && tab !== "warnings" && (
		<button
			type="button"
			className="primary pointer-coarse:h-11"
			onClick={() => setHistoryOpen(true)}
		>
			{t("Enable history")}
		</button>
	);
	return (
		<>
			<PageHeader title={t("Activity")}>
				<RefreshButton onRefresh={reload} />
			</PageHeader>
			<div className="space-y-6">
				<div className="list-toolbar">
					{ticked.length > 0 && (
						<SelectionBar
							count={ticked.length}
							onClear={() => setChosen(new Set())}
						>
							<SelectionAction
								label="Acknowledge"
								disabled={!fresh.length}
								onClick={() => void apply(fresh, acknowledgeWarning)}
							/>
							<SelectionAction
								label="Delete"
								danger
								onClick={() => setDoomed(ticked)}
							/>
						</SelectionBar>
					)}
					<div className="gives-way contents">
						<Toolbar
							search={search}
							onSearch={setSearch}
							filters={filters}
							live={{
								connected:
									tab === "logs" ? logs.connected : connected || !since,
								paused: !!paused,
								waiting,
								onToggle: () => setPaused(paused ? undefined : live),
							}}
							onHistory={() => setHistoryOpen(true)}
						/>
					</div>
				</div>
				{error && (
					<LoadError message={error} stale={!!operations} onRetry={refresh} />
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
				<div
					className={
						current
							? "min-[1152px]:grid min-[1152px]:grid-cols-[minmax(0,1fr)_clamp(21rem,34%,34rem)] min-[1152px]:items-start min-[1152px]:gap-6"
							: undefined
					}
				>
					<div className="min-w-0">
						{!shown.length && failure ? (
							<Empty
								icon={ErrorIcon}
								action={
									<button
										type="button"
										className="control pointer-coarse:h-11"
										onClick={() => {
											reload();
											for (const past of pasts) if (past.error) past.load();
										}}
									>
										{t("Try again")}
									</button>
								}
							>
								{t("The activity could not be read.")}
							</Empty>
						) : loading && !shown.length ? (
							<TimelineSkeleton />
						) : !shown.length ? (
							<Empty
								icon={ActivityIcon}
								action={
									filtered ? (
										<div className="flex flex-wrap justify-center gap-2">
											<button
												type="button"
												className="control pointer-coarse:h-11"
												onClick={() => {
													setSearch("");
													setState(ANY);
													setPeriod(ANY);
												}}
											>
												{t("Clear filters")}
											</button>
											{older}
										</div>
									) : (
										older || enable
									)
								}
							>
								{filtered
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
								selected={beside || drawer ? current?.key : undefined}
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
								end={
									older ||
									(tab === "warnings" ? (
										<p>
											{t("Incus keeps warnings until someone deletes them.")}
										</p>
									) : kept === false ? (
										<div className="flex flex-wrap items-center gap-x-4 gap-y-3">
											<p>
												{t(
													"Incus keeps no history: this page has listened since {time}.",
													{
														time: since
															? formatDateTime(since, { timeStyle: "short" })
															: "…",
													},
												)}
											</p>
											{enable}
										</div>
									) : (
										kept &&
										!pastBusy &&
										period === ANY && <p>{t("Nothing older is kept.")}</p>
									))
								}
							/>
						)}
					</div>
					{beside && detail && (
						<aside
							aria-label={t("Details")}
							className="timeline-detail sticky top-0 h-[calc(100svh-var(--announcement-h,0px)-11rem)] overflow-y-auto border-l pr-1 pl-6"
						>
							{detail}
						</aside>
					)}
				</div>
			</div>
			<Drawer
				title={t("Details")}
				open={!beside && drawer && !!current}
				onClose={() => setDrawer(false)}
			>
				<div className="timeline-detail">{detail}</div>
			</Drawer>
			<Drawer
				title={t("History and logs")}
				open={historyOpen}
				onClose={() => {
					setHistoryOpen(false);
					setRound(round + 1);
				}}
			>
				<History />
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
