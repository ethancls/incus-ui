// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { useCallback, useEffect, useState } from "react";
import loki from "@/assets/loki.svg";
import { useT } from "@/i18n";
import { ConfirmDialog } from "@/layout/controls";
import { LogsIcon } from "@/layout/icons";
import { LoadError } from "@/monitoring/panels";
import type { Retention } from "./history-api.ts";
import { createJob, message } from "./job.ts";
import { Keeping, KeepingRow } from "./keeping.tsx";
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

const logs = createJob({
	icon: LogsIcon,
	title: "Updating the logs",
	done: "Logs updated",
	failed: "Could not change the logs",
});

/** Turns the storage of Incus logs on and off, once usage history is on. */
export function KeptLogs({ ready }: { ready: boolean }) {
	const t = useT();
	const [status, setStatus] = useState<LogsStatus>();
	const [loadError, setLoadError] = useState<string>();
	const [confirming, setConfirming] = useState(false);
	const working = logs.useWorking();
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
		<>
			{loadError && !status && (
				<LoadError message={loadError} stale={false} onRetry={read} />
			)}
			{!status && !loadError && (
				<Skeleton className="h-80 w-full rounded-2xl" />
			)}
			{status && (
				<Keeping
					label="Logs"
					logo={loki}
					about="logs"
					info={t("Keeps what happens on Incus and who did it.")}
					state={status.state}
					enabled={status.enabled}
					working={working}
					failure={loadError}
					actions={
						!status.enabled ? (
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
								{status.exposed ? (
									<button
										type="button"
										className="primary"
										disabled={busy}
										onClick={() => void logs.act("Renewing", () => setUpLogs())}
									>
										{t("Renew")}
									</button>
								) : (
									(status.outdated || status.state === "Stopped") && (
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
									)
								)}
								<button
									type="button"
									className="control text-destructive!"
									disabled={busy}
									onClick={() => setConfirming(true)}
								>
									{t("Turn off")}
								</button>
							</>
						)
					}
					rows={
						working ? undefined : status.enabled ? (
							<>
								<KeepingRow label="Container">
									<EntityLink path={`/1.0/instances/${LOGS_NAME}`} />
								</KeepingRow>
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
						) : (
							ready && (
								<>
									<PlacementRows
										places={places}
										value={wanted}
										onChange={setChosen}
									/>
									<Kept value={retention} onChange={setRetention} />
								</>
							)
						)
					}
				>
					{(status.exposed || status.outdated) && !busy && (
						<p role="alert" className="text-destructive">
							{status.exposed
								? t("Access to the logs must be renewed.")
								: t("An update is needed.")}
						</p>
					)}
					{!status.enabled && !ready && !working && (
						<p className="text-muted-foreground">
							{t("Enable history first.")}
						</p>
					)}
				</Keeping>
			)}
			{confirming && (
				<ConfirmDialog
					title={t("Stop keeping logs?")}
					submit={t("Turn off")}
					onClose={() => setConfirming(false)}
					onConfirm={() => void logs.act("Removing", disableLogs)}
				>
					<p className="text-sm text-muted-foreground">
						{t("The kept logs are deleted.")}
					</p>
				</ConfirmDialog>
			)}
		</>
	);
}
