// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { statusLabel, translate, useT } from "@/i18n";
import { Dialog, Drawer, Info, Select } from "@/layout/controls";
import { ActivityIcon } from "@/layout/icons";
import { BusyLabel } from "@/layout/spinner";
import { formatBytes } from "@/monitoring/format";
import { Empty, LoadError, Status } from "@/monitoring/panels";
import {
	disableHistory,
	enableHistory,
	HISTORY_NAME,
	type HistoryStatus,
	MetricsForbidden,
	type Retention,
	readHistoryStatus,
	readMetrics,
	repairHistory,
	startHistory,
} from "./history-api.ts";
import { EntityLink, formatTime } from "./parts.tsx";

const message = (cause: unknown) =>
	cause instanceof Error ? cause.message : String(cause);

/** From the shortest to the longest. */
const retentions: readonly { value: Retention; label: string }[] = [
	{ value: "7d", label: "7 days" },
	{ value: "30d", label: "30 days" },
	{ value: "90d", label: "90 days" },
];
const days = (retention: Retention) => Number.parseInt(retention, 10);

/** Kept outside the tab: setting up takes a minute and outlives it. */
let job: { working?: string; failure?: string } = {};
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};
const publish = (next: typeof job) => {
	job = next;
	for (const listener of listeners) listener();
};

async function act(
	label: string,
	action: (step: (label: string) => void) => Promise<void>,
) {
	publish({ working: label });
	try {
		await action((working) => publish({ working }));
		publish({});
	} catch (cause) {
		publish({ failure: message(cause) });
	}
}

export function History() {
	const t = useT();
	const [status, setStatus] = useState<HistoryStatus>();
	const [loadError, setLoadError] = useState<string>();
	const { working, failure } = useSyncExternalStore(subscribe, () => job);
	const [confirming, setConfirming] = useState(false);
	const [shorter, setShorter] = useState<Retention>();
	const [metrics, setMetrics] = useState<string>();
	const [metricsOpen, setMetricsOpen] = useState(false);
	const [metricsBusy, setMetricsBusy] = useState(false);
	const [metricsError, setMetricsError] = useState<string>();
	const [metricsForbidden, setMetricsForbidden] = useState(false);
	const loadMetrics = () => {
		setMetricsBusy(true);
		setMetricsError(undefined);
		setMetricsForbidden(false);
		readMetrics().then(
			(text) => {
				setMetrics(text);
				setMetricsOpen(true);
				setMetricsBusy(false);
			},
			(cause) => {
				if (cause instanceof MetricsForbidden) setMetricsForbidden(true);
				else setMetricsError(message(cause));
				setMetricsBusy(false);
			},
		);
	};
	const keep = (retention: Retention) =>
		void act("Applying", () => repairHistory(retention));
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
		<div className="max-w-sm space-y-6 py-2 text-sm">
			{loadError && (
				<LoadError message={loadError} stale={!!status} onRetry={read} />
			)}
			{failure && (
				<p role="alert" className="text-destructive break-words">
					{failure}
				</p>
			)}
			{status && (
				<>
					<dl className="grid grid-cols-[6rem_1fr] gap-y-3">
						<dt className="flex items-center gap-1 text-muted-foreground">
							{t("History")}
							<Info about="history" page="metrics/">
								{t(
									"Runs Prometheus in a container on this server to keep processor, memory and network usage.",
								)}
							</Info>
						</dt>
						<dd aria-live="polite" className="flex items-center gap-2">
							<Status status={status.state ?? ""} busy={!!working}>
								{working
									? translate(working)
									: !status.enabled
										? t("Off")
										: status.state === "Running"
											? t("On")
											: statusLabel(status.state ?? "")}
							</Status>
						</dd>
						{status.enabled && !working && (
							<>
								<dt className="text-muted-foreground">{t("Container")}</dt>
								<dd>
									<EntityLink path={`/1.0/instances/${HISTORY_NAME}`} />
								</dd>
								<dt className="text-muted-foreground">{t("Memory")}</dt>
								<dd className="tabular-nums">{formatBytes(status.memory)}</dd>
								<dt className="text-muted-foreground">{t("Last sample")}</dt>
								<dd className="tabular-nums">
									{status.sampled ? formatTime(status.sampled) : t("None")}
								</dd>
								<dt className="self-center text-muted-foreground">
									{t("Kept")}
								</dt>
								<dd>
									<Select
										label="Kept"
										options={retentions}
										value={status.retention ?? "7d"}
										onChange={(value) => {
											const next = value as Retention;
											const now = status.retention ?? "7d";
											if (days(next) < days(now)) setShorter(next);
											else if (next !== now) keep(next);
										}}
										className="max-w-36"
									/>
								</dd>
							</>
						)}
					</dl>
					{status.outdated && !working && (
						<p role="alert" className="text-destructive">
							{t(
								"Prometheus needs an update: Incus or this interface has changed.",
							)}
						</p>
					)}
					<div className="flex gap-2">
						{!status.enabled ? (
							<button
								type="button"
								className="primary"
								disabled={!!working || !!status.blocked}
								onClick={() => void act("Preparing", enableHistory)}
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
										onClick={() => void act("Repairing", () => repairHistory())}
									>
										{t("Repair")}
									</button>
								)}
								{status.state === "Stopped" && !status.outdated && (
									<button
										type="button"
										className="primary"
										disabled={!!working}
										onClick={() => void act("Starting", startHistory)}
									>
										{t("Start")}
									</button>
								)}
								<button
									type="button"
									className="control"
									disabled={!!working}
									onClick={() => setConfirming(true)}
								>
									{t("Turn off")}
								</button>
							</>
						)}
					</div>
					{status.blocked && (
						<p className="text-muted-foreground">{status.blocked}</p>
					)}
				</>
			)}
			{!status && !loadError && (
				<Empty icon={ActivityIcon}>{t("Reading")}</Empty>
			)}
			<section className="space-y-2 border-t pt-4">
				<h3 className="text-[13px] text-muted-foreground">{t("Metrics")}</h3>
				<p className="text-muted-foreground">
					{t(
						"Incus exposes Prometheus metrics at /1.0/metrics for certificates of type metrics.",
					)}
				</p>
				{metricsForbidden && (
					<p className="text-muted-foreground">
						{t(
							"This session's certificate is not a metrics certificate. Create one under Access to read the metrics.",
						)}
					</p>
				)}
				{metricsError && (
					<p role="alert" className="break-words text-destructive">
						{metricsError}
					</p>
				)}
				<button
					type="button"
					className="control"
					disabled={metricsBusy}
					aria-busy={metricsBusy}
					onClick={loadMetrics}
				>
					<BusyLabel busy={metricsBusy}>{t("Read metrics")}</BusyLabel>
				</button>
			</section>
			<Drawer
				title={t("Metrics")}
				side="bottom"
				open={metricsOpen}
				onClose={() => setMetricsOpen(false)}
			>
				<pre className="log max-h-[60vh] overflow-auto text-xs">
					{metrics ?? ""}
				</pre>
			</Drawer>
			{shorter && (
				<Dialog
					title={t("Keep less history?")}
					onClose={() => setShorter(undefined)}
					footer={
						<>
							<button
								type="button"
								className="control"
								onClick={() => setShorter(undefined)}
							>
								{t("Cancel")}
							</button>
							<button
								type="button"
								className="control text-destructive!"
								onClick={() => {
									setShorter(undefined);
									keep(shorter);
								}}
							>
								{t("Keep less")}
							</button>
						</>
					}
				>
					<p className="text-sm text-muted-foreground">
						{t("Older measurements are deleted.")}
					</p>
				</Dialog>
			)}
			{confirming && (
				<Dialog
					title={t("Turn off history?")}
					onClose={() => setConfirming(false)}
					footer={
						<>
							<button
								type="button"
								className="control"
								onClick={() => setConfirming(false)}
							>
								{t("Cancel")}
							</button>
							<button
								type="button"
								className="control text-destructive!"
								onClick={() => {
									setConfirming(false);
									void act("Removing", disableHistory);
								}}
							>
								{t("Turn off")}
							</button>
						</>
					}
				>
					<p className="text-sm text-muted-foreground">
						{t("The collected history is deleted.")}
					</p>
				</Dialog>
			)}
		</div>
	);
}
