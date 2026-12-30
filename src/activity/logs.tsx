// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useCallback, useEffect, useState } from "react";
import { statusLabel, translate, useT } from "@/i18n";
import { Dialog, Info } from "@/layout/controls";
import { LoadError, Status } from "@/monitoring/panels";
import type { Retention } from "./history-api.ts";
import { createJob, message } from "./job.ts";
import { Kept } from "./kept.tsx";
import {
	disableLogs,
	enableLogs,
	LOGS_NAME,
	type LogsStatus,
	placeLogs,
	readLogsStatus,
	setUpLogs,
} from "./logs-api.ts";
import { EntityLink } from "./parts.tsx";
import { PlacementRows, usePlaces } from "./placement.tsx";
import { DEFAULT_MEMORY, type Placement, roomiest } from "./placement-api.ts";

const logs = createJob();

/** Turns the storage of Incus logs on and off, once usage history is on. */
export function KeptLogs({ ready }: { ready: boolean }) {
	const t = useT();
	const [status, setStatus] = useState<LogsStatus>();
	const [loadError, setLoadError] = useState<string>();
	const [confirming, setConfirming] = useState(false);
	const { working, failure } = logs.use();
	const places = usePlaces(!!working);
	const [chosen, setChosen] = useState<Placement>();
	const [retention, setRetention] = useState<Retention>("7d");
	const wanted = chosen ?? {
		...(places && roomiest(places)),
		memory: DEFAULT_MEMORY,
	};
	const read = useCallback(
		() =>
			readLogsStatus().then(
				(next) => {
					setStatus(next);
					setLoadError(undefined);
				},
				(cause) => setLoadError(message(cause)),
			),
		[],
	);
	useEffect(() => {
		if (!working) void read();
		const timer = setInterval(() => void read(), 5000);
		return () => clearInterval(timer);
	}, [read, working]);
	const busy = !!working || !ready;
	return (
		<section className="space-y-4 border-t pt-4">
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
							{t("Logs")}
							<Info about="logs">
								{t(
									"Runs Loki in a container on this server to keep Incus logs and who did what. Logs from inside instances are not included.",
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
									<EntityLink path={`/1.0/instances/${LOGS_NAME}`} />
								</dd>
								<PlacementRows
									places={places}
									value={status.placement ?? wanted}
									used={status.memory}
									disabled={busy}
									onChange={(next) => {
										const now = status.placement;
										if (now)
											void logs.act("Applying", () => placeLogs(now, next));
									}}
								/>
								<Kept
									value={status.retention}
									loss={t("Older logs are deleted.")}
									disabled={busy}
									onChange={(retention) =>
										void logs.act("Applying", () => setUpLogs(retention))
									}
								/>
							</>
						)}
						{!status.enabled && !working && ready && (
							<>
								<PlacementRows
									places={places}
									value={wanted}
									onChange={setChosen}
								/>
								<Kept value={retention} onChange={setRetention} />
							</>
						)}
					</dl>
					{status.outdated && !busy && (
						<p role="alert" className="text-destructive">
							{t("Loki needs an update: Incus or this interface has changed.")}
						</p>
					)}
					<div className="flex gap-2">
						{!status.enabled ? (
							<button
								type="button"
								className="primary"
								disabled={busy}
								onClick={() =>
									void logs.act("Preparing", (step) =>
										enableLogs(step, wanted, retention),
									)
								}
							>
								{t("Keep logs")}
							</button>
						) : (
							<>
								{(status.outdated || status.state === "Stopped") && (
									<button
										type="button"
										className="primary"
										disabled={busy}
										onClick={() =>
											void logs.act("Repairing", () => setUpLogs())
										}
									>
										{status.outdated ? t("Repair") : t("Start")}
									</button>
								)}
								<button
									type="button"
									className="control"
									disabled={busy}
									onClick={() => setConfirming(true)}
								>
									{t("Turn off")}
								</button>
							</>
						)}
					</div>
					{!status.enabled && !ready && !working && (
						<p className="text-muted-foreground">
							{t("Enable history first; logs are read through it.")}
						</p>
					)}
				</>
			)}
			{confirming && (
				<Dialog
					title={t("Stop keeping logs?")}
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
									void logs.act("Removing", disableLogs);
								}}
							>
								{t("Turn off")}
							</button>
						</>
					}
				>
					<p className="text-sm text-muted-foreground">
						{t("The kept logs are deleted.")}
					</p>
				</Dialog>
			)}
		</section>
	);
}
