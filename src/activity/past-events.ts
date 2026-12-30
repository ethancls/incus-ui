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

/**
 * What was kept before a time, newest first and read page by page.
 * Nothing is read, and `kept` stays false, while Incus logs are not stored.
 */
export function usePastEvents(
	type: EventType,
	enabled: boolean,
	since: number | undefined,
	project: string | undefined,
) {
	const [kept, setKept] = useState(false);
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
				const on = await logsEnabled(abort.signal);
				if (abort.signal.aborted) return;
				setKept(on);
				if (!on) return;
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
		events: events ?? [],
		kept: enabled && kept,
		busy: enabled && busy,
		error: enabled ? error : undefined,
		more: enabled && kept && !!past && !past.ended,
		/** Continues after the oldest entry read so far, or starts again. */
		load: () => {
			if (since) void read(events ?? [], events?.at(-1)?.time ?? since);
		},
	};
}
