// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useSyncExternalStore } from "react";
import { translate } from "@/i18n";
import { notifyFailure } from "@/layout/toast";

export const message = (cause: unknown) =>
	cause instanceof Error ? cause.message : String(cause);

interface Progress {
	working?: string;
}

/** A change followed outside the tab: it takes a minute and outlives it. `failed` is said if it breaks. */
export function createJob(failed: string) {
	let progress: Progress = {};
	const listeners = new Set<() => void>();
	const subscribe = (listener: () => void) => {
		listeners.add(listener);
		return () => listeners.delete(listener);
	};
	const publish = (next: Progress) => {
		progress = next;
		for (const listener of listeners) listener();
	};
	return {
		// Named as a hook, or the compiler keeps its first answer and skips the call.
		useProgress: () => useSyncExternalStore(subscribe, () => progress),
		async act(
			label: string,
			action: (step: (label: string) => void) => Promise<void>,
		) {
			publish({ working: label });
			try {
				await action((working) => publish({ working }));
			} catch (cause) {
				notifyFailure(translate(failed), cause);
			}
			publish({});
		},
	};
}
