// SPDX-FileCopyrightText: © 2026 Joseph Maldjian <joseph.maldjian@hyecompany.com>
// SPDX-License-Identifier: Apache-2.0

import { client } from "virtual:incus-client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useT } from "@/i18n";
import { useMonitor } from "@/monitoring/monitor";
import { readableMessage, readErrorHelp } from "./announcement";
import { RefreshIcon } from "./icons";
import {
	getReadErrors,
	type ReadErrorEntry,
	subscribeReadErrors,
} from "./read-errors";
import {
	dismiss,
	type Message,
	notifyFailure,
	type Tone,
	timeoutOf,
	toasts,
} from "./toast";

const ID = "connection";
/** Long enough to see that the press was taken, when the answer changes nothing. */
const RETRY_SHOWN_MS = 600;

interface Trouble extends Message {
	tone: Tone;
}

/** The read error worth telling: one that leaves a page empty before one that only makes it old. */
export function worstRead(
	reports: readonly Pick<ReadErrorEntry, "message" | "stale">[],
): { message: string; stale: boolean } | undefined {
	return reports.find((report) => !report.stale) ?? reports[0];
}

/**
 * Keeps one toast in step with the connection: lost, out of date, or failing to read.
 * It is changed in place while the trouble lasts and leaves when it is over.
 */
export function ConnectionStatus() {
	const t = useT();
	const [upgrading, setUpgrading] = useState(false);
	const connection = useSyncExternalStore(
		client.subscribe,
		client.connectionSnapshot,
		client.connectionSnapshot,
	);
	const reports = useSyncExternalStore(
		subscribeReadErrors,
		getReadErrors,
		getReadErrors,
	);
	const monitor = useMonitor();
	const read = worstRead([
		...reports,
		...(monitor.error
			? [
					{
						message: monitor.error,
						stale: !!monitor.instances || !!monitor.server,
					},
				]
			: []),
	]);

	const upgrade = async () => {
		setUpgrading(true);
		try {
			const result = await client.upgrade();
			if (result.ready) return location.reload();
			notifyFailure(
				t("Incus UI could not be updated"),
				result.reason ?? t("The application could not update yet."),
			);
		} catch (cause) {
			notifyFailure(t("Incus UI could not be updated"), cause);
		}
		setUpgrading(false);
	};
	const reconnect = {
		label: t("Reconnect"),
		icon: RefreshIcon,
		run: () => location.reload(),
	};
	const retry = {
		label: t("Try again"),
		icon: RefreshIcon,
		run: () => {
			for (const again of new Set([
				...getReadErrors().map((report) => report.retry),
				monitor.refresh,
			])) {
				try {
					again?.();
				} catch {
					// One source failing to retry does not stop the others.
				}
			}
			return new Promise((done) => setTimeout(done, RETRY_SHOWN_MS));
		},
	};
	const documentation = (docs?: string) =>
		docs ? [{ label: t("Documentation"), href: docs }] : [];

	const trouble = (): Trouble | undefined => {
		if (upgrading) return { tone: "loading", title: t("Updating Incus UI") };
		if (connection.phase === "incompatible")
			return {
				tone: "error",
				title: t("Incompatible versions"),
				detail: t("Close the other Incus UI tabs, then reconnect."),
				raw: connection.error,
				lasting: true,
				actions: [reconnect],
			};
		if (connection.phase !== "ready" && connection.phase !== "connecting")
			return {
				tone: "warning",
				title: t("Connection lost"),
				detail: t("Work already accepted by the server goes on."),
				raw: connection.error,
				lasting: true,
				actions: [
					reconnect,
					...documentation(
						connection.error && readErrorHelp(connection.error).docs,
					),
				],
			};
		if (read) {
			const reason = readableMessage(read.message);
			const { hint, docs } = readErrorHelp(reason);
			return {
				tone: read.stale ? "warning" : "error",
				title: read.stale
					? t("Incus stopped responding")
					: t("Incus could not be read"),
				detail: [reason, hint].filter(Boolean).join("\n"),
				raw: read.message.trim() === reason ? undefined : read.message,
				lasting: true,
				actions: [retry, ...documentation(docs)],
			};
		}
		if (connection.phase === "ready" && connection.updateAvailable)
			return {
				tone: "info",
				title: t("Update available"),
				actions: [{ label: t("Update and reload"), run: upgrade }],
			};
		return undefined;
	};
	const current = trouble();
	// What is read, and not the functions: a new render must not say it again.
	const words =
		current &&
		JSON.stringify([
			current.tone,
			current.title,
			current.detail,
			current.raw,
			current.actions?.map((action) => action.label),
		]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the words are the trigger.
	useEffect(() => {
		if (!current) return dismiss(ID);
		const { tone, title, detail, ...data } = current;
		toasts.add({
			id: ID,
			title,
			description: detail,
			type: tone,
			priority: tone === "error" ? "high" : "low",
			// It leaves with its cause, and news of an update waits to be pressed.
			timeout: tone === "info" ? 0 : timeoutOf(tone),
			data,
		});
	}, [words]);
	useEffect(() => () => dismiss(ID), []);
	return null;
}
