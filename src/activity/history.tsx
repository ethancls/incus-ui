// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { useCallback, useEffect, useState } from "react";
import prometheus from "@/assets/prometheus.svg";
import { useT } from "@/i18n";
import { ConfirmDialog } from "@/layout/controls";
import { ClockChartIcon } from "@/layout/icons";
import { LoadError } from "@/monitoring/panels";
import {
	disableHistory,
	enableHistory,
	HISTORY_NAME,
	type HistoryStatus,
	placeHistory,
	type Retention,
	readHistoryStatus,
	repairHistory,
	startHistory,
} from "./history-api.ts";
import { createJob, message } from "./job.ts";
import { Keeping, KeepingRow } from "./keeping.tsx";
import { Kept } from "./kept.tsx";
import { KeptLogs } from "./logs.tsx";
import { disableLogs } from "./logs-api.ts";
import { CurrentMetrics } from "./metrics.tsx";
import { EntityLink, formatTime } from "./parts.tsx";
import { PlacementRows, usePlaces } from "./placement.tsx";
import { DEFAULT_MEMORY, type Placement, roomiest } from "./placement-api.ts";

const history = createJob({
	icon: ClockChartIcon,
	title: "Updating the history",
	done: "History updated",
	failed: "Could not change the history",
});

/** Logs are read through the history container, so they go with it. */
const removeAll = async () => {
	await disableLogs();
	await disableHistory();
};

export function History() {
	const t = useT();
	const [status, setStatus] = useState<HistoryStatus>();
	const [loadError, setLoadError] = useState<string>();
	const working = history.useWorking();
	const places = usePlaces(!!working);
	const [chosen, setChosen] = useState<Placement>();
	const [retention, setRetention] = useState<Retention>("7d");
	const wanted = chosen ?? {
		...(places && roomiest(places)),
		memory: DEFAULT_MEMORY,
	};
	const [confirming, setConfirming] = useState(false);
	const read = useCallback(
		() =>
			readHistoryStatus().then(
				(next) => {
					setStatus(next);
					setLoadError(undefined);
				},
				(cause) => setLoadError(message(cause)),
			),
		[],
	);
	// Reads again as soon as a change finishes.
	useEffect(() => {
		if (!working) void read();
		const timer = setInterval(() => void read(), 5000);
		return () => clearInterval(timer);
	}, [read, working]);
	return (
		<div className="@container space-y-4 text-sm">
			{loadError && (
				<LoadError message={loadError} stale={!!status} onRetry={read} />
			)}
			<div className="grid gap-4 @4xl:grid-cols-2">
				{status ? (
					<Keeping
						label="History"
						logo={prometheus}
						about="history"
						page="metrics/"
						info={t("Keeps processor, memory and network usage over time.")}
						state={status.state}
						enabled={status.enabled}
						working={working}
						actions={
							!status.enabled ? (
								<button
									type="button"
									className="primary"
									disabled={!!working || !!status.blocked}
									onClick={() =>
										void history.act("Preparing", (step) =>
											enableHistory(step, wanted, retention),
										)
									}
								>
									{t("Enable history")}
								</button>
							) : (
								<>
									{status.outdated && (
										<button
											type="button"
											className="primary"
											disabled={!!working}
											onClick={() =>
												void history.act("Repairing", () => repairHistory())
											}
										>
											{t("Repair")}
										</button>
									)}
									{status.state === "Stopped" && !status.outdated && (
										<button
											type="button"
											className="primary"
											disabled={!!working}
											onClick={() => void history.act("Starting", startHistory)}
										>
											{t("Start")}
										</button>
									)}
									<button
										type="button"
										className="control text-destructive!"
										disabled={!!working}
										onClick={() => setConfirming(true)}
									>
										{t("Turn off")}
									</button>
								</>
							)
						}
						rows={
							working || status.blocked ? undefined : status.enabled ? (
								<>
									<KeepingRow label="Container">
										<EntityLink path={`/1.0/instances/${HISTORY_NAME}`} />
									</KeepingRow>
									<PlacementRows
										places={places}
										value={status.placement ?? wanted}
										used={status.memory}
										onChange={(next) => {
											const now = status.placement;
											if (now)
												void history.act("Applying", () =>
													placeHistory(now, next),
												);
										}}
									/>
									<Kept
										value={status.retention}
										loss={t("Older measurements are deleted.")}
										onChange={(retention) =>
											void history.act("Applying", () =>
												repairHistory(retention),
											)
										}
									/>
									<KeepingRow label="Last sample">
										<span className="tabular-nums">
											{status.sampled ? formatTime(status.sampled) : t("None")}
										</span>
									</KeepingRow>
								</>
							) : (
								<>
									<PlacementRows
										places={places}
										value={wanted}
										onChange={setChosen}
									/>
									<Kept value={retention} onChange={setRetention} />
								</>
							)
						}
					>
						{status.outdated && !working && (
							<p role="alert" className="text-destructive">
								{t("An update is needed.")}
							</p>
						)}
						{status.blocked && (
							<p className="text-muted-foreground">{status.blocked}</p>
						)}
					</Keeping>
				) : (
					!loadError && <Skeleton className="h-80 w-full rounded-2xl" />
				)}
				{(status || !loadError) && (
					<KeptLogs ready={!!status?.enabled && !working} />
				)}
			</div>
			<CurrentMetrics />
			{confirming && (
				<ConfirmDialog
					title={t("Turn off history?")}
					submit={t("Turn off")}
					onClose={() => setConfirming(false)}
					onConfirm={() => void history.act("Removing", removeAll)}
				>
					<p className="text-sm text-muted-foreground">
						{t("The kept history and logs are deleted.")}
					</p>
				</ConfirmDialog>
			)}
		</div>
	);
}
