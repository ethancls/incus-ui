// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useSyncExternalStore } from "react";
import { translate } from "@/i18n";
import { type TaskWords, track } from "@/layout/task";

export const message = (cause: unknown) =>
	cause instanceof Error ? cause.message : String(cause);

/** A change followed outside the tab: it takes a minute and outlives it. */
export function createJob(words: TaskWords) {
	let working: string | undefined;
	const listeners = new Set<() => void>();
	const subscribe = (listener: () => void) => {
		listeners.add(listener);
		return () => listeners.delete(listener);
	};
	const publish = (next?: string) => {
		working = next;
		for (const listener of listeners) listener();
	};
	const act = async (
		label: string,
		action: (step: (label: string) => void) => Promise<void>,
	): Promise<void> => {
		await track(
			{
				title: translate(words.title),
				done: translate(words.done),
				failed: translate(words.failed),
				icon: words.icon,
				retry: () => void act(label, action),
			},
			(report) => {
				const step = (next: string) => {
					publish(next);
					report({ label: next });
				};
				step(label);
				return action(step);
			},
		).catch(() => {});
		publish();
	};
	return {
		// Named as a hook, or the compiler keeps its first answer and skips the call.
		useWorking: () => useSyncExternalStore(subscribe, () => working),
		act,
	};
}
