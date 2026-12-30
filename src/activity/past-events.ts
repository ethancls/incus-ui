// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useCallback, useEffect, useRef, useState } from "react";
import { message } from "./job.ts";
import { LOGS_PAGE, logsEnabled, readPastEvents } from "./logs-api.ts";
import type { EventType, LiveEvent } from "./stream.ts";

interface Past {
	events: LiveEvent[];
	/** Nothing older is stored. */
	ended: boolean;
}

/** Whether Incus logs are stored; undefined until known. */
export function useLogsKept() {
	const [kept, setKept] = useState<boolean>();
	useEffect(() => {
		const abort = new AbortController();
		logsEnabled(abort.signal).then(setKept, () => {
			if (!abort.signal.aborted) setKept(false);
		});
		return () => abort.abort();
	}, []);
	return kept;
}

/**
 * What was kept before a time, newest first and read page by page.
 * Another time, as after a lost connection, starts over from there.
 */
export function usePastEvents(
	type: EventType,
	enabled: boolean,
	since: number | undefined,
	project: string | undefined,
) {
	const [past, setPast] = useState<Past>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const reading = useRef<AbortController>(undefined);

	const read = useCallback(
		async (known: LiveEvent[], before: number) => {
			reading.current?.abort();
			const abort = new AbortController();
			reading.current = abort;
			setBusy(true);
			setError(undefined);
			try {
				const page = await readPastEvents(type, before, project, abort.signal);
				if (abort.signal.aborted) return;
				setPast({
					events: [...known, ...page],
					ended: page.length < LOGS_PAGE,
				});
			} catch (cause) {
				if (!abort.signal.aborted) setError(message(cause));
			} finally {
				if (reading.current === abort) setBusy(false);
			}
		},
		[type, project],
	);

	useEffect(() => {
		if (!enabled || !since) return;
		setPast(undefined);
		void read([], since);
		return () => reading.current?.abort();
	}, [enabled, since, read]);

	const events = enabled ? past?.events : undefined;
	return {
		/** Undefined until the first answer. */
		events,
		busy: enabled && busy,
		error: enabled ? error : undefined,
		more: enabled && !!past && !past.ended,
		/** Continues after the oldest entry read so far, or starts again. */
		load: () => {
			if (since) void read(events ?? [], events?.at(-1)?.time ?? since);
		},
	};
}
