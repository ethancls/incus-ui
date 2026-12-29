// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import { useT } from "@/i18n";
import { Glyph, Hint } from "@/layout/controls";
import { type Column, DataTable, SearchField } from "@/layout/data-table";
import { ActivityIcon } from "@/layout/icons";
import { Empty, LoadError, Status } from "@/monitoring/panels";
import { useProjectScope } from "../../shared/state/src/index.ts";
import { cancelOperation, type Operation } from "./api.ts";
import { OperationDetail } from "./operation-detail.tsx";
import { EntityLink, formatDuration, formatTime } from "./parts.tsx";
import { hasFailed, isRunning, useActivity } from "./stream.ts";

/** Incus reports progress as text such as "rootfs: 45% (12MB/s)". */
function progress({ metadata }: Operation): string | undefined {
	const entry = Object.entries(metadata ?? {}).find(
		([key, value]) => key.endsWith("_progress") && typeof value === "string",
	);
	return entry?.[1] as string | undefined;
}

const targets = ({ resources }: Operation) => [
	...new Set(Object.values(resources ?? {}).flat()),
];

function State({ operation }: { operation: Operation }) {
	const failed = hasFailed(operation);
	const running = isRunning(operation);
	const text = running ? progress(operation) : undefined;
	const percent = text?.match(/(\d+)%/)?.[1];
	return (
		<span className="flex flex-col justify-center">
			<span
				className={`flex items-center gap-2 ${failed ? "text-destructive" : ""}`}
			>
				<Status status={operation.status} busy={running} />
				{text && (
					<span className="text-muted-foreground tabular-nums">{text}</span>
				)}
			</span>
			{percent && (
				<span
					role="progressbar"
					aria-label={operation.description}
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={Number(percent)}
					className="mt-1.5 block h-1 w-48 overflow-hidden rounded-full bg-(--track)"
				>
					<span
						className="block h-full rounded-full bg-primary transition-[width] duration-300 ease-(--ease) motion-reduce:transition-none"
						style={{ width: `${percent}%` }}
					/>
				</span>
			)}
			{failed && operation.err && (
				<span className="max-w-md text-[13px] whitespace-normal text-destructive">
					{operation.err}
				</span>
			)}
		</span>
	);
}

function useNow(active: boolean) {
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		if (!active) return;
		setNow(Date.now());
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, [active]);
	return now;
}

export function Operations() {
	const t = useT();
	const { operations, error, refresh, watch } = useActivity();
	const { scope } = useProjectScope();
	const [search, setSearch] = useState("");
	const [failure, setFailure] = useState<string>();
	const [cancelling, setCancelling] = useState<ReadonlySet<string>>(new Set());
	const [opened, setOpened] = useState<Operation>();
	const now = useNow(!!operations?.some(isRunning));
	useEffect(() => watch(), [watch]);
	const term = search.trim().toLowerCase();
	const rows = (operations ?? []).filter(
		(operation) =>
			(scope.allProjects ||
				!operation.project ||
				operation.project === scope.project) &&
			[
				operation.description,
				operation.status,
				operation.err,
				...targets(operation),
			]
				.join(" ")
				.toLowerCase()
				.includes(term),
	);
	const cancel = async (operation: Operation) => {
		setFailure(undefined);
		setCancelling((current) => new Set(current).add(operation.id));
		try {
			await cancelOperation(operation.id);
		} catch (cause) {
			setFailure(cause instanceof Error ? cause.message : String(cause));
		}
		setCancelling((current) => {
			const next = new Set(current);
			next.delete(operation.id);
			return next;
		});
	};
	const columns: Column<Operation>[] = [
		{
			key: "operation",
			label: "Operation",
			value: ({ description }) => description,
			cell: (operation) => (
				<button
					type="button"
					className="item-link text-left"
					onClick={() => setOpened(operation)}
				>
					{operation.description ?? t("Operation")}
				</button>
			),
		},
		{
			key: "target",
			label: "Target",
			value: (operation) => targets(operation).join(" ") || undefined,
			cell: (operation) => {
				const paths = targets(operation);
				return paths.length ? (
					<span className="flex gap-2">
						{paths.map((path) => (
							<EntityLink key={path} path={path} />
						))}
					</span>
				) : (
					t("None")
				);
			},
		},
		{
			key: "status",
			label: "Status",
			value: ({ status }) => status,
			cell: (operation) => <State operation={operation} />,
		},
		...(scope.allProjects
			? [
					{
						key: "project",
						label: "Project",
						value: ({ project }: Operation) => project,
					},
				]
			: []),
		{
			key: "started",
			label: "Started",
			value: ({ created_at }) => Date.parse(created_at),
			cell: ({ created_at }) => (
				<span className="tabular-nums">{formatTime(created_at)}</span>
			),
		},
		{
			key: "duration",
			label: "Duration",
			align: "right",
			value: (operation) =>
				(isRunning(operation) ? now : Date.parse(operation.updated_at)) -
				Date.parse(operation.created_at),
			cell: (operation) => (
				<span className="tabular-nums">
					{formatDuration(
						(isRunning(operation) ? now : Date.parse(operation.updated_at)) -
							Date.parse(operation.created_at),
					)}
				</span>
			),
		},
	];
	return (
		<div className="space-y-4">
			{error && (
				<LoadError message={error} stale={!!operations} onRetry={refresh} />
			)}
			{failure && (
				<p role="alert" className="rounded-xl border px-4 py-3 text-sm">
					{failure}
				</p>
			)}
			<div className="flex justify-end">
				<SearchField
					label={t("Search operations")}
					value={search}
					onChange={setSearch}
				/>
			</div>
			<DataTable
				label={t("Operations")}
				loading={!operations}
				empty={
					<Empty icon={ActivityIcon}>
						{term ? t("Nothing matches") : t("No recent operations")}
					</Empty>
				}
				rows={rows}
				columns={columns}
				rowKey={({ id }) => id}
				rowLabel={({ description }) => description ?? "operation"}
				reveal
				actions={(operation) =>
					isRunning(operation) &&
					operation.may_cancel && (
						<Hint text={t("Cancel")}>
							<button
								type="button"
								className="icon-button"
								aria-label={t("Cancel {description}", {
									description: operation.description,
								})}
								disabled={cancelling.has(operation.id)}
								onClick={() => void cancel(operation)}
							>
								<Glyph name="remove" />
							</button>
						</Hint>
					)
				}
			/>
			{opened && (
				<OperationDetail
					key={opened.id}
					operation={opened}
					onClose={() => setOpened(undefined)}
					onChanged={refresh}
				/>
			)}
		</div>
	);
}
