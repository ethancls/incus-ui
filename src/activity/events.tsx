// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import { useT } from "@/i18n";
import { Copy } from "@/layout/controls";
import { type Column, DataTable, SearchField } from "@/layout/data-table";
import { ActivityIcon, FreezeIcon, StartIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import { DetailsPanel } from "@/resources/details";
import { useProjectScope } from "../../shared/state/src/index.ts";
import { readCertificateNames } from "./api.ts";
import { EntityLink, formatTime } from "./parts.tsx";
import {
	type EventType,
	type LiveEvent,
	useActivity,
	useLogs,
} from "./stream.ts";

const types: { key?: EventType; label: string }[] = [
	{ label: "All" },
	{ key: "lifecycle", label: "Lifecycle" },
	{ key: "logging", label: "Logs" },
	{ key: "operation", label: "Operations" },
];

const toggle =
	"row h-8 px-3 text-sm text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground pointer-coarse:h-11";

const levelColor: Record<string, string> = {
	error: "text-destructive",
	fatal: "text-destructive",
	panic: "text-destructive",
	warn: "text-primary",
	warning: "text-primary",
};

export function Events() {
	const t = useT();
	const { events, connected } = useActivity();
	const logs = useLogs();
	const { scope } = useProjectScope();
	const [type, setType] = useState<EventType>();
	const [debug, setDebug] = useState(false);
	const [search, setSearch] = useState("");
	const [frozen, setFrozen] = useState<LiveEvent[]>();
	const [open, setOpen] = useState<LiveEvent>();
	const [names, setNames] = useState<Record<string, string>>({});
	useEffect(() => {
		// Restricted callers cannot list certificates; the fingerprint then stays.
		readCertificateNames().then(setNames, () => {});
	}, []);
	const who = ({ requestor }: LiveEvent) => {
		const name = requestor?.username;
		if (!name) return requestor?.protocol;
		return (
			names[name] ?? (/^[0-9a-f]{64}$/.test(name) ? name.slice(0, 12) : name)
		);
	};
	// Both feeds number their own events, so the key carries the type.
	const live = [
		...events,
		...logs.events.filter((event) => event.type === "logging"),
	].sort((a, b) => b.time - a.time);
	const term = search.trim().toLowerCase();
	const rows = (frozen ?? live)
		.filter(
			(event) =>
				(!type || event.type === type) &&
				(debug || event.level !== "debug") &&
				(scope.allProjects ||
					!event.project ||
					event.project === scope.project) &&
				[event.message, event.source, event.project, who(event), event.level]
					.join(" ")
					.toLowerCase()
					.includes(term),
		)
		.slice(0, 200);
	const columns: Column<LiveEvent>[] = [
		{
			key: "time",
			label: "Time",
			cell: (event) => (
				<button
					type="button"
					className="row -mx-2 h-8 px-2 tabular-nums"
					aria-label={t("Details of {message}", { message: event.message })}
					onClick={() => setOpen(event)}
				>
					{formatTime(event.time)}
				</button>
			),
		},
		{
			key: "type",
			label: "Type",
			cell: ({ type, level }) => (
				<span className={levelColor[level ?? ""] ?? "text-muted-foreground"}>
					{type === "logging" ? level : type}
				</span>
			),
		},
		{
			key: "event",
			label: "Event",
			cell: ({ message }) => (
				<span className="block max-w-md truncate">{message}</span>
			),
		},
		{
			key: "source",
			label: "Source",
			cell: (event) =>
				event.source?.startsWith("/1.0/") ? (
					<EntityLink path={event.source.split(" ")[0] as string} />
				) : (
					<span className="block max-w-sm truncate text-muted-foreground">
						{event.source || t("None")}
					</span>
				),
		},
		{
			key: "by",
			label: "By",
			cell: (event) => who(event) ?? t("None"),
		},
		...(scope.allProjects
			? [
					{
						key: "project",
						label: "Project",
						cell: ({ project }: LiveEvent) => project ?? t("None"),
					},
				]
			: []),
	];
	const PauseIcon = frozen ? StartIcon : FreezeIcon;
	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<fieldset className="flex flex-wrap gap-1">
					<legend className="sr-only">{t("Filter by type")}</legend>
					{types.map(({ key, label }) => (
						<button
							key={label}
							type="button"
							aria-pressed={type === key}
							onClick={() => setType(key)}
							className={toggle}
						>
							{t(label)}
						</button>
					))}
				</fieldset>
				<div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
					<button
						type="button"
						aria-pressed={debug}
						onClick={() => setDebug(!debug)}
						className={toggle}
					>
						{t("Debug")}
					</button>
					<button
						type="button"
						aria-pressed={!!frozen}
						onClick={() => setFrozen(frozen ? undefined : live)}
						className={`${toggle} inline-flex items-center gap-2`}
					>
						<PauseIcon className="size-4 text-primary" />
						{frozen ? t("Resume") : t("Pause")}
					</button>
					<SearchField
						label={t("Search events")}
						value={search}
						onChange={setSearch}
					/>
				</div>
			</div>
			<DataTable
				label={t("Events")}
				rows={rows}
				columns={columns}
				rowKey={(event) => `${event.type === "logging"}:${event.id}`}
				rowLabel={({ message }) => message}
				empty={
					<Empty icon={ActivityIcon}>
						{!connected
							? t("Connecting")
							: term || type
								? t("Nothing matches")
								: t("Waiting for events")}
					</Empty>
				}
			/>
			<DetailsPanel
				open={!!open}
				title={open?.message ?? ""}
				loading={false}
				fields={
					open && [
						["Time", formatTime(open.time)],
						["By", who(open)],
						[
							"From",
							open.requestor?.address && (
								<Copy value={open.requestor.address} />
							),
						],
						["Source", open.source],
					]
				}
				onClose={() => setOpen(undefined)}
			>
				<pre className="log">{JSON.stringify(open?.raw, null, 2)}</pre>
			</DetailsPanel>
		</div>
	);
}
