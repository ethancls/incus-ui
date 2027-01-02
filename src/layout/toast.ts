// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Toast } from "@base-ui/react/toast";
import type { ComponentType } from "react";
import { translate } from "@/i18n";
import { Refused } from "@/monitoring/api";
import { readableMessage } from "./announcement";
import { ForbiddenIcon } from "./icons";

export type Tone = "error" | "warning" | "info" | "success" | "loading";

export interface ToastAction {
	label: string;
	icon?: ComponentType<{ className?: string }>;
	/** What pressing it does; the toast closes after, unless it is a lasting one. */
	run?(): unknown;
	/** A page of the app to open instead. */
	to?: string;
	/** A page outside the app to open instead. */
	href?: string;
}

export interface ToastData {
	icon?: ComponentType<{ className?: string }>;
	actions?: ToastAction[];
	/** How many times the same message came while it was shown. */
	count?: number;
	/** Stays until its cause is gone: nobody can close it. */
	lasting?: boolean;
	/** The raw words of the failure, folded. */
	raw?: string;
	/** How far a task is. Kept out of the message, or every step would be read aloud. */
	progress?: {
		subscribe(listener: () => void): () => void;
		get(): { percent?: number; detail?: string };
	};
}

export interface Message extends Omit<ToastData, "count" | "progress"> {
	title: string;
	/** One line that says why, or what follows. */
	detail?: string;
}

export const toasts = Toast.createToastManager<ToastData>();

/** A success or a piece of news leaves by itself; what went wrong waits to be read. */
const LEAVES_AFTER = 5000;
/** With something to press, there is a little more time to reach it. */
const LEAVES_AFTER_WITH_ACTION = 8000;

export const timeoutOf = (tone: Tone, actions?: ToastAction[]) =>
	tone !== "success" && tone !== "info"
		? 0
		: actions?.length
			? LEAVES_AFTER_WITH_ACTION
			: LEAVES_AFTER;

/** The messages on screen, so that one said again is counted and not repeated. */
const shown = new Map<string, number>();

/** Says something in the corner of the app, from a component or from anywhere else. */
export function notify(
	tone: Exclude<Tone, "loading">,
	{ title, detail, ...data }: Message,
): string {
	const id = `${tone}:${title}:${detail ?? ""}`;
	const count = (shown.get(id) ?? 0) + 1;
	shown.set(id, count);
	return toasts.add({
		id,
		title,
		description: detail,
		type: tone,
		priority: tone === "error" ? "high" : "low",
		timeout: timeoutOf(tone, data.actions),
		data: { ...data, count },
		onClose: () => shown.delete(id),
	});
}

/** The words a failure is told with: the reason of Incus, made readable. */
export function reasonOf(cause: unknown): string {
	const reason = readableMessage(
		cause instanceof Error ? cause.message : String(cause),
	);
	// Alone, these words say no more than the code does.
	return cause instanceof Refused &&
		/^(forbidden|not authori[sz]ed|unauthori[sz]ed)\.?$/i.test(reason)
		? translate("Your account does not have this right.")
		: reason;
}

export interface Failed {
	name: string;
	cause: unknown;
}

type Description = Message & { tone: "error" | "warning" };

/** What could not be done, then why. A refusal of Incus is a warning. */
export const describeFailure = (title: string, cause: unknown): Description => {
	const refused = cause instanceof Refused;
	return {
		tone: refused ? "warning" : "error",
		title,
		detail: reasonOf(cause),
		icon: refused ? ForbiddenIcon : undefined,
	};
};

/** A whole batch in one message: it names what failed, and why. */
export function describeFailures(
	one: string,
	many: string,
	failures: Failed[],
): Description {
	const [first] = failures;
	if (failures.length === 1 && first)
		return describeFailure(translate(one, { name: first.name }), first.cause);
	const byReason = new Map<string, string[]>();
	for (const { name, cause } of failures) {
		const reason = reasonOf(cause);
		byReason.set(reason, [...(byReason.get(reason) ?? []), name]);
	}
	return {
		...describeFailure(
			translate(many, { length: failures.length }),
			failures.find(({ cause }) => !(cause instanceof Refused))?.cause ??
				first?.cause,
		),
		detail: [...byReason]
			.map(([reason, names]) =>
				translate("{name}: {value}", { name: names.join(", "), value: reason }),
			)
			.join("\n"),
	};
}

export function notifyFailure(
	title: string,
	cause: unknown,
	actions?: ToastAction[],
): string {
	const { tone, ...message } = describeFailure(title, cause);
	return notify(tone, { ...message, actions });
}

/** "one" is said for a single failure, about "{name}"; "many" for several, about "{length}" of them. */
export function notifyFailures(
	one: string,
	many: string,
	failures: Failed[],
): void {
	if (!failures.length) return;
	const { tone, ...message } = describeFailures(one, many, failures);
	notify(tone, message);
}

export const dismiss = (id: string) => toasts.close(id);
