// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { Operation } from "@/activity/api";
import { logsEnabled, readKeptFailures } from "@/activity/logs-api";
import { hasFailed, isRunning, useActivity } from "@/activity/stream";
import { useCan } from "@/auth/rights";
import { useT } from "@/i18n";
import { ConfirmDialog } from "@/layout/controls";
import { ErrorIcon, LogsIcon, RestartIcon, StartIcon } from "@/layout/icons";
import { usePreference } from "@/layout/preferences";
import { notifyFailure } from "@/layout/toast";
import {
	changeState,
	formatDate,
	type InstanceDetail,
	type InstanceId,
	message,
} from "./api.ts";
import { powerFailures } from "./power.ts";
import { useLoad } from "./use-load.ts";

const CANCELLED = 401;

function concerns(operation: Operation, { project, name }: InstanceId) {
	return Object.values(operation.resources ?? {})
		.flat()
		.some((path) => {
			const url = new URL(path, "http://incus");
			const owner =
				url.searchParams.get("project") ?? operation.project ?? "default";
			const own = `/1.0/instances/${encodeURIComponent(name)}`;
			return (
				owner === project &&
				(url.pathname === own || url.pathname.startsWith(`${own}/`))
			);
		});
}

/**
 * The failure that still says something about the instance: nothing it did since
 * has worked. An instance in error keeps its last one whatever came after.
 */
export function lastFailure(
	operations: readonly Operation[],
	instance: Pick<
		InstanceDetail,
		"project" | "name" | "status" | "last_used_at"
	>,
): Operation | undefined {
	const finished = operations
		.filter(
			(operation) =>
				// Terminals and consoles are sessions, not work done on the instance.
				operation.class === "task" &&
				!isRunning(operation) &&
				operation.status_code !== CANCELLED &&
				concerns(operation, instance),
		)
		.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
	if (instance.status === "Error") return finished.find(hasFailed);
	const [latest] = finished;
	if (!latest || !hasFailed(latest)) return undefined;
	// It has started since.
	return Date.parse(latest.updated_at) < Date.parse(instance.last_used_at ?? "")
		? undefined
		: latest;
}

/** Incus forgets an operation seconds after its end, so this tab's memory comes first, then what the collector kept. */
function useLastFailure(instance: InstanceDetail) {
	const { operations } = useActivity();
	const { project, name, status } = instance;
	const seen = operations?.some(
		(operation) => !isRunning(operation) && concerns(operation, instance),
	);
	const down = status === "Error" || status === "Stopped";
	const asked = !!operations && !seen && down;
	const kept = useLoad(
		`failure:${project}/${name}:${asked}`,
		async (signal): Promise<Operation[]> =>
			asked && (await logsEnabled(signal))
				? readKeptFailures(instance, Date.now(), signal)
				: [],
	);
	return {
		failed: lastFailure(
			[...(operations ?? []), ...(kept.data ?? [])],
			instance,
		),
		settled: !!operations && (!!kept.data || !!kept.error),
	};
}

const REMEMBERED = 5;

/** Why an instance is in error or refused its last operation, and what to do next. */
export function FailureBanner({
	instance,
	pending,
	onPending,
	refresh,
	told,
	onTold,
}: {
	instance: InstanceDetail;
	pending?: string;
	onPending(progress: string | undefined): void;
	refresh(): void;
	/** The reason a toast just gave: it is not said twice. */
	told?: string;
	onTold(reason: string | undefined): void;
}) {
	const t = useT();
	const { project, name } = instance;
	const inError = instance.status === "Error";
	const { failed: found, settled } = useLastFailure(instance);
	const [dismissed, setDismissed] = usePreference<string>(
		"dismissed-failures",
		"",
	);
	const ids = dismissed.split(",").filter(Boolean);
	const failed =
		found && (inError || (!ids.includes(found.id) && found.err !== told))
			? found
			: undefined;
	const [confirming, setConfirming] = useState(false);
	const reason = failed?.err;
	const powers = useCan()("instance.state", project, name);
	if (!inError && !failed) return null;

	const startable =
		powers &&
		instance.status === "Stopped" &&
		/^(Starting|Restarting) instance$/.test(failed?.description ?? "");
	const start = async () => {
		onTold(undefined);
		onPending("Starting");
		try {
			await changeState(instance, "start");
		} catch (cause) {
			notifyFailure(t(powerFailures.start[0], { name }), cause);
			onTold(message(cause));
		}
		onPending(undefined);
		refresh();
	};
	const forceRestart = async () => {
		onPending("Restarting");
		try {
			await changeState(instance, "restart", true);
		} finally {
			onPending(undefined);
			refresh();
		}
	};
	return (
		<section
			aria-label={t("Last failure")}
			className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 rounded-xl border px-4 py-3 text-sm"
		>
			<div role="alert" className="flex min-w-0 flex-1 basis-72 gap-2.5">
				<ErrorIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
				<div className="min-w-0">
					<p className="font-medium">
						{failed
							? t("Failed: {operation}", {
									operation: t(failed.description ?? "Operation"),
								})
							: t("This instance is in error")}
					</p>
					{(reason || settled) && (
						<p className="mt-0.5 break-words text-muted-foreground">
							{reason || t("Incus gave no reason. The logs may say more.")}
						</p>
					)}
					{failed && (
						<p className="mt-0.5 text-[13px] text-muted-foreground tabular-nums">
							{formatDate(failed.updated_at)}
						</p>
					)}
				</div>
			</div>
			<div className="flex flex-wrap items-center gap-2">
				{(inError || failed) && (
					<Link
						to="/instances/$project/$name/logs"
						params={{ project, name }}
						className="control"
					>
						<LogsIcon className="size-4 text-primary" />
						{t("View logs")}
					</Link>
				)}
				{inError && powers && (
					<button
						type="button"
						className="primary"
						disabled={!!pending}
						onClick={() => setConfirming(true)}
					>
						<RestartIcon className="size-4" />
						{t("Restart")}
					</button>
				)}
				{startable && (
					<button
						type="button"
						className="primary"
						disabled={!!pending}
						onClick={() => void start()}
					>
						<StartIcon className="size-4" />
						{t("Start")}
					</button>
				)}
				{!inError && (
					<button
						type="button"
						className="control"
						onClick={() => {
							if (failed)
								setDismissed([failed.id, ...ids].slice(0, REMEMBERED).join());
						}}
					>
						{t("Dismiss")}
					</button>
				)}
			</div>
			{confirming && (
				<ConfirmDialog
					title={t("Force restart {name}?", { name })}
					submit={t("Force restart")}
					onClose={() => setConfirming(false)}
					onConfirm={forceRestart}
				>
					<p className="text-muted-foreground">
						{t(
							"Incus cannot shut down an instance in error cleanly, so its unsaved state is lost.",
						)}
					</p>
				</ConfirmDialog>
			)}
		</section>
	);
}
