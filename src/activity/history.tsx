// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useCallback, useEffect, useState } from "react";
import { Dialog } from "@/layout/controls";
import { formatBytes } from "@/monitoring/format";
import { Empty, LoadError, StatusDot } from "@/monitoring/panels";
import {
	disableHistory,
	enableHistory,
	HISTORY_NAME,
	type HistoryStatus,
	readHistoryStatus,
	startHistory,
} from "./history-api.ts";
import { EntityLink } from "./parts.tsx";

const message = (cause: unknown) =>
	cause instanceof Error ? cause.message : String(cause);

export function History() {
	const [status, setStatus] = useState<HistoryStatus>();
	const [loadError, setLoadError] = useState<string>();
	const [working, setWorking] = useState<string>();
	const [failure, setFailure] = useState<string>();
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
	useEffect(() => {
		void read();
		const timer = setInterval(() => void read(), 5000);
		return () => clearInterval(timer);
	}, [read]);
	const act = async (label: string, action: () => Promise<void>) => {
		setFailure(undefined);
		setWorking(label);
		try {
			await action();
		} catch (cause) {
			setFailure(message(cause));
		}
		await read();
		setWorking(undefined);
	};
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
						<dt className="text-muted-foreground">History</dt>
						<dd aria-live="polite" className="flex items-center gap-2">
							<StatusDot
								status={!working && status.state === "Running" ? "Running" : ""}
							/>
							{working ??
								(!status.enabled
									? "Off"
									: status.state === "Running"
										? "On"
										: status.state)}
						</dd>
						{status.enabled && !working && (
							<>
								<dt className="text-muted-foreground">Container</dt>
								<dd>
									<EntityLink path={`/1.0/instances/${HISTORY_NAME}`} />
								</dd>
								<dt className="text-muted-foreground">Memory</dt>
								<dd className="tabular-nums">{formatBytes(status.memory)}</dd>
								<dt className="text-muted-foreground">Kept</dt>
								<dd>7 days</dd>
							</>
						)}
					</dl>
					<div className="flex gap-2">
						{!status.enabled ? (
							<button
								type="button"
								className="primary"
								disabled={!!working || !!status.blocked}
								onClick={() =>
									void act("Preparing", () => enableHistory(setWorking))
								}
							>
								Enable history
							</button>
						) : (
							<>
								{status.state === "Stopped" && (
									<button
										type="button"
										className="primary"
										disabled={!!working}
										onClick={() => void act("Starting", startHistory)}
									>
										Start
									</button>
								)}
								<button
									type="button"
									className="control"
									disabled={!!working}
									onClick={() => setConfirming(true)}
								>
									Turn off
								</button>
							</>
						)}
					</div>
					{status.blocked && (
						<p className="text-muted-foreground">{status.blocked}</p>
					)}
				</>
			)}
			{!status && !loadError && <Empty>Reading</Empty>}
			{confirming && (
				<Dialog
					title="Turn off history?"
					onClose={() => setConfirming(false)}
					footer={
						<>
							<button
								type="button"
								className="control"
								onClick={() => setConfirming(false)}
							>
								Cancel
							</button>
							<button
								type="button"
								className="control text-destructive!"
								onClick={() => {
									setConfirming(false);
									void act("Removing", disableHistory);
								}}
							>
								Turn off
							</button>
						</>
					}
				>
					<p className="text-sm text-muted-foreground">
						The collected history is deleted.
					</p>
				</Dialog>
			)}
		</div>
	);
}
