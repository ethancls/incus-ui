// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useSyncExternalStore } from "react";
import { useT } from "@/i18n";
import { useMonitor } from "@/monitoring/monitor";
import { Announcement, readableMessage, readErrorHelp } from "./announcement";
import { RefreshIcon, ServerIcon } from "./icons";
import {
	getReadErrors,
	type ReadErrorEntry,
	subscribeReadErrors,
} from "./read-errors";

interface ActiveError {
	message: string;
	stale: boolean;
	retries: (() => void)[];
}

function pickError(
	reports: readonly ReadErrorEntry[],
	monitorMessage: string | undefined,
	monitorStale: boolean,
	monitorRetry?: () => void,
): ActiveError | undefined {
	const items: ActiveError[] = [];
	const byMessage = new Map<string, ActiveError>();
	const add = (message: string, stale: boolean, retry?: () => void) => {
		const key = message.trim();
		if (!key) return;
		const existing = byMessage.get(key);
		if (existing) {
			existing.stale = existing.stale || stale;
			if (retry) existing.retries.push(retry);
			return;
		}
		const item: ActiveError = {
			message: key,
			stale,
			retries: retry ? [retry] : [],
		};
		byMessage.set(key, item);
		items.push(item);
	};
	for (const report of reports) add(report.message, report.stale, report.retry);
	if (monitorMessage) add(monitorMessage, monitorStale, monitorRetry);
	return items.find((item) => !item.stale) ?? items[0];
}

/** The single read error shown at the top of the layout, fed by pages and the monitor. */
export function ReadErrorBanner() {
	const t = useT();
	const reports = useSyncExternalStore(
		subscribeReadErrors,
		getReadErrors,
		getReadErrors,
	);
	const monitor = useMonitor();
	const stale = !!monitor.instances || !!monitor.server;
	const active = pickError(reports, monitor.error, stale, monitor.refresh);
	if (!active) return null;
	const text = readableMessage(active.message);
	const help = readErrorHelp(text);
	const retry = () => {
		const callbacks = new Set<() => void>();
		for (const report of reports) {
			if (report.retry) callbacks.add(report.retry);
		}
		if (monitor.error) callbacks.add(monitor.refresh);
		for (const callback of callbacks) {
			try {
				callback();
			} catch {
				// One source failing to retry does not stop the others.
			}
		}
	};
	return (
		<Announcement
			title={
				active.stale
					? t("Incus stopped responding")
					: t("Incus could not be read")
			}
			message={text}
			tone={active.stale ? "warning" : "danger"}
			flush
			hint={help.hint}
			docs={help.docs}
			actions={
				<>
					<button type="button" onClick={retry} className="control">
						<RefreshIcon className="size-4" />
						{t("Try again")}
					</button>
					<Link to="/settings" className="control">
						<ServerIcon className="size-4" />
						{t("Server settings")}
					</Link>
				</>
			}
		/>
	);
}
