// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ComponentType } from "react";
import { translate } from "@/i18n";
import { type Progress, Refused, type Report } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import { announceCreated } from "./created";
import {
	describeFailure,
	describeFailures,
	type Failed,
	notify,
	reasonOf,
	type ToastAction,
	type ToastData,
	timeoutOf,
	toasts,
} from "./toast";

/** Sooner than this, a task ends before anyone could read that it began. */
const SHOWN_AFTER = 400;

/** Some of a batch failed: each one keeps its own reason. */
export class Several extends Error {
	constructor(
		/** Said for a single failure, about `{name}`. */
		readonly one: string,
		/** Said for several, about `{length}` of them. */
		readonly many: string,
		readonly failures: Failed[],
	) {
		const [first] = failures;
		super(
			failures.length === 1 && first
				? reasonOf(first.cause)
				: failures.map(({ name }) => name).join(", "),
		);
	}
}

/** The person stopped it: nothing failed. */
export class Cancelled extends Error {}

export interface TaskWords {
	/** While it runs, such as "Copying nixos". */
	title: string;
	/** Once it worked. */
	done: string;
	/** When it did not. */
	failed: string;
	icon?: ComponentType<{ className?: string }>;
}

interface TaskOptions<T> extends TaskWords {
	/** Where its result is, when the person is not already looking at it. */
	open?(result: T): ToastAction | undefined;
	/** Starts again what failed. */
	retry?(cause: unknown): void;
	/** Says that it worked even when it was quick, because nothing on the page shows it. */
	confirm?: boolean;
	/** Whether the page tells the failure itself, beside what was asked. */
	inline?(): boolean;
}

/** How much has left, as a person reads it. */
export const sentOf = (sent: number, total: number) =>
	translate("{value} of {total}", {
		value: formatBytes(sent),
		total: formatBytes(total),
	});

/** The speed Incus puts beside a percentage, which has its own place in the toast. */
const withoutPercent = (label: string) => {
	const [, speed] = label.match(/\d+%(?: \((.+)\))?/) ?? [];
	return /\d+%/.test(label) ? speed : label;
};

let last = 0;

/**
 * Follows a task in one toast, which turns into its result. It belongs to no page, so it goes on
 * when the person moves through the app. A quick one that works is not mentioned.
 */
export async function track<T>(
	{ title, done, failed, icon, open, retry, confirm, inline }: TaskOptions<T>,
	work: (report: Report, signal: AbortSignal) => Promise<T>,
): Promise<T> {
	const id = `task:${++last}`;
	const controller = new AbortController();
	const listeners = new Set<() => void>();
	let progress: ReturnType<NonNullable<ToastData["progress"]>["get"]> = {};
	let cancel: Progress["cancel"];
	let cancelled = false;
	let shown = false;

	const publish = (next: typeof progress) => {
		progress = next;
		for (const listener of listeners) listener();
	};
	const source: ToastData["progress"] = {
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		get: () => progress,
	};
	const stop = async () => {
		cancelled = true;
		try {
			if (cancel === true) controller.abort();
			else await cancel?.();
		} catch {
			// Too late to stop it: the task tells how it ended.
			cancelled = false;
		}
	};
	const data = (): ToastData => ({
		icon,
		progress: source,
		actions: cancel ? [{ label: translate("Cancel"), run: stop }] : undefined,
	});
	const timer = setTimeout(() => {
		shown = true;
		toasts.add({ id, title, type: "loading", timeout: 0, data: data() });
	}, SHOWN_AFTER);
	const report: Report = (next) => {
		publish({
			percent: next.percent,
			detail: withoutPercent(translate(next.label)),
		});
		if (!!cancel !== !!next.cancel) {
			cancel = next.cancel;
			if (shown) toasts.update(id, { data: data() });
		} else cancel = next.cancel;
	};

	try {
		const result = await work(report, controller.signal);
		clearTimeout(timer);
		const action = open?.(result);
		publish({});
		if (shown || action || confirm)
			toasts.add({
				id,
				title: done,
				type: "success",
				timeout: timeoutOf("success", action && [action]),
				data: {
					progress: shown ? source : undefined,
					actions: action && [action],
				},
			});
		return result;
	} catch (cause) {
		clearTimeout(timer);
		if (cancelled) {
			toasts.close(id);
			notify("info", {
				title: translate("Cancelled: {task}", { task: title }),
			});
			throw new Cancelled(title);
		}
		if (inline?.()) {
			toasts.close(id);
			throw cause;
		}
		const again = retry &&
			!(cause instanceof Refused) && [
				{ label: translate("Try again"), run: () => retry(cause) },
			];
		const {
			tone,
			title: what,
			detail,
			...rest
		} = cause instanceof Several
			? describeFailures(cause.one, cause.many, cause.failures)
			: describeFailure(failed, cause);
		toasts.add({
			id,
			title: what,
			description: detail,
			type: tone,
			priority: tone === "error" ? "high" : "low",
			timeout: 0,
			data: { ...rest, actions: again || undefined },
		});
		throw cause;
	}
}

/**
 * Sends a request and gives the page back as soon as Incus accepted it: a refusal is thrown to
 * the form, and what comes later is followed in a toast.
 */
export function handOver<T>(
	options: Omit<TaskOptions<T>, "inline" | "retry">,
	work: (report: Report, signal: AbortSignal) => Promise<T>,
	/** Runs once it ended, well or not. */
	after?: (worked: boolean) => void,
): Promise<void> {
	const end = (worked: boolean) => {
		if (worked) announceCreated();
		after?.(worked);
	};
	const retry = () =>
		void track({ ...options, retry }, work).then(
			() => end(true),
			() => end(false),
		);
	return new Promise((resolve, reject) => {
		let accepted = false;
		track({ ...options, retry, inline: () => !accepted }, (report, signal) =>
			work((progress) => {
				accepted = true;
				resolve();
				report(progress);
			}, signal),
		).then(
			() => {
				end(true);
				resolve();
			},
			(cause) => {
				if (accepted) end(false);
				else reject(cause);
			},
		);
	});
}
