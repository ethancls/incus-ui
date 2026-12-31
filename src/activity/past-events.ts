// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useCallback, useEffect, useRef, useState } from "react";
import type { Operation } from "./api.ts";
import { message } from "./job.ts";
import {
	LOGS_PAGE,
	logsEnabled,
	readPastEvents,
	readPastOperations,
} from "./logs-api.ts";
import type { EventType, LiveEvent } from "./stream.ts";

interface Past<T> {
	items: T[];
	/** Nothing older is stored. */
	ended: boolean;
}

/** Whether Incus logs are stored; undefined until known, asked again each round. */
export function useLogsKept(round: number) {
	const [kept, setKept] = useState<boolean>();
	// biome-ignore lint/correctness/useExhaustiveDependencies: Each round asks again.
	useEffect(() => {
		const abort = new AbortController();
		logsEnabled(abort.signal).then(setKept, () => {
			if (!abort.signal.aborted) setKept(false);
		});
		return () => abort.abort();
	}, [round]);
	return kept;
}

/**
 * What was kept before a time, newest first and read page by page.
 * Another time, as after a lost connection, starts over from there.
 */
function usePast<T>(
	read: (before: number, signal: AbortSignal) => Promise<T[]>,
	at: (item: T) => number,
	enabled: boolean,
	since: number | undefined,
) {
	const [past, setPast] = useState<Past<T>>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const reading = useRef<AbortController>(undefined);

	const more = useCallback(
		async (known: T[], before: number) => {
			reading.current?.abort();
			const abort = new AbortController();
			reading.current = abort;
			setBusy(true);
			setError(undefined);
			try {
				const page = await read(before, abort.signal);
				if (abort.signal.aborted) return;
				setPast({
					items: [...known, ...page],
					ended: page.length < LOGS_PAGE,
				});
			} catch (cause) {
				if (!abort.signal.aborted) setError(message(cause));
			} finally {
				if (reading.current === abort) setBusy(false);
			}
		},
		[read],
	);

	useEffect(() => {
		if (!enabled || !since) return;
		setPast(undefined);
		void more([], since);
		return () => reading.current?.abort();
	}, [enabled, since, more]);

	const items = enabled ? past?.items : undefined;
	return {
		/** Undefined until the first answer. */
		items,
		busy: enabled && busy,
		error: enabled ? error : undefined,
		more: enabled && !!past && !past.ended,
		/** Continues after the oldest entry read so far, or starts again. */
		load: () => {
			if (!since) return;
			const last = items?.at(-1);
			void more(items ?? [], last ? at(last) : since);
		},
	};
}

export function usePastEvents(
	type: EventType,
	enabled: boolean,
	since: number | undefined,
	project: string | undefined,
) {
	const read = useCallback(
		(before: number, signal: AbortSignal) =>
			readPastEvents(type, before, project, signal),
		[type, project],
	);
	return usePast(read, (event: LiveEvent) => event.time, enabled, since);
}

/** The operations the collector copied into Loki. */
export function usePastOperations(enabled: boolean, since: number | undefined) {
	const read = useCallback(
		(before: number, signal: AbortSignal) => readPastOperations(before, signal),
		[],
	);
	return usePast(
		read,
		(operation: Operation) => Date.parse(operation.updated_at ?? ""),
		enabled,
		since,
	);
}
