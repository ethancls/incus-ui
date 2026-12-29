// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { Hint } from "@/layout/controls";
import { type Column, DataTable, SearchField } from "@/layout/data-table";
import { CheckIcon, DeleteIcon } from "@/layout/icons";
import { Empty, LoadError } from "@/monitoring/panels";
import { ConfirmDelete } from "@/resources/confirm-delete";
import { useProjectScope } from "../../shared/state/src/index.ts";
import { acknowledgeWarning, deleteWarning, type Warning } from "./api.ts";
import { EntityLink, formatTime } from "./parts.tsx";

const severity: Record<string, string> = {
	high: "text-destructive",
	moderate: "text-primary",
};

export function Warnings({
	data,
	error,
	refresh,
}: {
	data?: Warning[];
	error?: string;
	refresh(): void;
}) {
	const { scope } = useProjectScope();
	const [search, setSearch] = useState("");
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	const [doomed, setDoomed] = useState<Warning[]>();
	const [failures, setFailures] = useState<string[]>([]);
	const term = search.trim().toLowerCase();
	const rows = (data ?? []).filter(
		(warning) =>
			(scope.allProjects ||
				!warning.project ||
				warning.project === scope.project) &&
			[
				warning.type,
				warning.last_message,
				warning.severity,
				warning.status,
				warning.entity_url,
			]
				.join(" ")
				.toLowerCase()
				.includes(term),
	);
	const chosen = rows.filter(({ uuid }) => selected.has(uuid));
	const apply = async (
		targets: Warning[],
		action: (uuid: string) => Promise<void>,
	) => {
		setFailures([]);
		await Promise.all(
			targets.map(async (warning) => {
				try {
					await action(warning.uuid);
				} catch (cause) {
					setFailures((current) => [
						...current,
						`${warning.type}: ${cause instanceof Error ? cause.message : String(cause)}`,
					]);
				}
			}),
		);
		setSelected(new Set());
		refresh();
	};
	const columns: Column<Warning>[] = [
		{
			key: "severity",
			label: "Severity",
			value: (warning) => warning.severity,
			cell: (warning) => (
				<span className={severity[warning.severity]}>{warning.severity}</span>
			),
		},
		{
			key: "warning",
			label: "Warning",
			value: ({ type }) => type,
			cell: ({ type, last_message }) => (
				<span className="block max-w-lg py-2 whitespace-normal">
					{type}
					{last_message && (
						<span className="block text-[13px] text-muted-foreground">
							{last_message}
						</span>
					)}
				</span>
			),
		},
		{
			key: "entity",
			label: "Entity",
			value: ({ entity_url }) => entity_url,
			cell: ({ entity_url }) =>
				entity_url ? <EntityLink path={entity_url} /> : "–",
		},
		{ key: "status", label: "Status", value: ({ status }) => status },
		{ key: "count", label: "Count", value: ({ count }) => count },
		{
			key: "seen",
			label: "Last seen",
			value: ({ last_seen_at }) => Date.parse(last_seen_at),
			cell: ({ last_seen_at }) => (
				<span className="tabular-nums">{formatTime(last_seen_at)}</span>
			),
		},
	];
	const open = chosen.filter(({ status }) => status === "new");
	return (
		<div className="space-y-4">
			{error && <LoadError message={error} stale={!!data} onRetry={refresh} />}
			{failures.length > 0 && (
				<div role="alert" className="rounded-xl border px-4 py-3 text-sm">
					{failures.map((failure) => (
						<p key={failure}>{failure}</p>
					))}
				</div>
			)}
			<div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-1 text-sm">
					{chosen.length > 0 && (
						<>
							<span className="mr-2 pl-3 tabular-nums">
								{chosen.length} selected
							</span>
							<button
								type="button"
								disabled={!open.length}
								onClick={() => void apply(open, acknowledgeWarning)}
								className="row inline-flex h-8 items-center gap-2 px-3 disabled:opacity-40"
							>
								<CheckIcon className="size-4 text-primary" />
								Acknowledge
							</button>
							<button
								type="button"
								onClick={() => setDoomed(chosen)}
								className="row inline-flex h-8 items-center gap-2 px-3"
							>
								<DeleteIcon className="size-4 text-primary" />
								Delete
							</button>
						</>
					)}
				</div>
				<SearchField
					label="Search warnings"
					value={search}
					onChange={setSearch}
				/>
			</div>
			{rows.length || (!data && !error) ? (
				<DataTable
					label="Warnings"
					loading={!data}
					rows={rows}
					columns={columns}
					rowKey={({ uuid }) => uuid}
					rowLabel={({ type }) => type}
					selected={selected}
					onSelect={setSelected}
					actions={(warning) => (
						<div className="flex justify-end">
							{warning.status === "new" && (
								<Hint text="Acknowledge">
									<button
										type="button"
										className="icon-button"
										aria-label={`Acknowledge ${warning.type}`}
										onClick={() => void apply([warning], acknowledgeWarning)}
									>
										<CheckIcon className="size-4" />
									</button>
								</Hint>
							)}
							<Hint text="Delete">
								<button
									type="button"
									className="icon-button"
									aria-label={`Delete ${warning.type}`}
									onClick={() => setDoomed([warning])}
								>
									<DeleteIcon className="size-4" />
								</button>
							</Hint>
						</div>
					)}
				/>
			) : (
				data && <Empty>{data.length ? "Nothing matches" : "No warnings"}</Empty>
			)}
			{doomed && (
				<ConfirmDelete
					names={doomed.map(({ type }) => type)}
					onCancel={() => setDoomed(undefined)}
					onConfirm={() => {
						setDoomed(undefined);
						void apply(doomed, deleteWarning);
					}}
				/>
			)}
		</div>
	);
}
