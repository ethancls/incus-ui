// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useSyncExternalStore } from "react";
import { useCan } from "@/auth/rights";
import {
	longRanges,
	type TimeRange,
	timeRanges,
} from "@/monitoring/usage-bars";
import { useProjectScope } from "../../shared/state/src/index.ts";
import {
	HISTORY_NAME,
	type HistoryFile,
	type HistoryRange,
	type HistorySeries,
	type HistorySubject,
	isEnabled,
	type Retention,
	readHistoryFile,
	readRetention,
} from "./history-api.ts";

const REFRESH_MS = 60_000;
/** Prometheus measures and writes the shortest range this often. */
const SHORT_REFRESH_MS = 15_000;
/** Older than this, Prometheus has stopped and this browser knows better. */
const STALE_MS = 5 * 60_000;
/** Days are written less often. */
const STALE_DAYS_MS = 30 * 60_000;

/** One bar for each measurement, so that none stays empty between two. */
const SHORT_RANGE: TimeRange = {
	...timeRanges[0],
	width: SHORT_REFRESH_MS,
	count: 20,
	major: 4,
};

const names = new Map<string, HistoryRange>([
	[timeRanges[0].label, "5m"],
	[timeRanges[1].label, "1h"],
	[timeRanges[2].label, "24h"],
	[longRanges[0].label, "7d"],
	[longRanges[1].label, "30d"],
]);

export type StoredPoint = { time: number } & Partial<
	Record<HistorySeries, number>
>;

export interface Past {
	points: StoredPoint[];
	/** The range to draw them over. */
	range: TimeRange;
}

/** Adds up the series that match, moment by moment. */
export function toPoints(
	file: HistoryFile,
	matches: (metric: { project?: string; name?: string }) => boolean,
): StoredPoint[] {
	const byTime = new Map<number, StoredPoint>();
	for (const series of ["cpu", "memory", "received", "sent"] as const)
		for (const { metric, values } of file[series].data.result) {
			if (!matches(metric)) continue;
			for (const [seconds, value] of values) {
				const time = seconds * 1000;
				const point = byTime.get(time) ?? { time };
				point[series] = (point[series] ?? 0) + Number(value);
				byTime.set(time, point);
			}
		}
	return [...byTime.values()].sort((a, b) => a.time - b.time);
}

/** Kept between pages, so a chart opens with what was last read. */
const files = new Map<string, HistoryFile | undefined>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};

/** Unknown until the first answer, then the retention or null when history is off. */
let retention: Retention | null | undefined;

/** The ranges of several days that Prometheus keeps; undefined until known. */
export function useLongRanges() {
	const kept = useSyncExternalStore(subscribe, () => retention);
	useEffect(() => {
		const abort = new AbortController();
		readRetention(abort.signal)
			.catch(() => undefined)
			.then((next) => {
				if (abort.signal.aborted) return;
				retention = next ?? null;
				for (const listener of listeners) listener();
			});
		return () => abort.abort();
	}, []);
	if (kept === undefined) return;
	const days = kept ? Number.parseInt(kept, 10) : 0;
	return longRanges.filter(({ label }) => Number.parseInt(label, 10) <= days);
}

/** What Prometheus stored, or nothing when history is off, stopped or out of reach. */
function useStored(
	subject: HistorySubject,
	range: TimeRange,
	matches: Parameters<typeof toPoints>[1],
): Past | undefined {
	const name = names.get(range.label) ?? "24h";
	const key = `${subject}/${name}`;
	const file = useSyncExternalStore(subscribe, () => files.get(key));
	// The history is a file, which not every role opens.
	const reads = useCan()("instance.files", "default", HISTORY_NAME);
	useEffect(() => {
		if (!reads) return;
		const abort = new AbortController();
		const read = async () => {
			let next: HistoryFile | undefined;
			try {
				if (document.hidden) return;
				if (await isEnabled(abort.signal))
					next = await readHistoryFile(subject, name, abort.signal);
			} catch {
				// The charts keep what this browser measured.
			}
			if (abort.signal.aborted) return;
			files.set(key, next);
			for (const listener of listeners) listener();
		};
		void read();
		const timer = setInterval(
			() => void read(),
			name === "5m" ? SHORT_REFRESH_MS : REFRESH_MS,
		);
		// A page left in the background catches up as soon as it is seen again.
		document.addEventListener("visibilitychange", read);
		return () => {
			abort.abort();
			clearInterval(timer);
			document.removeEventListener("visibilitychange", read);
		};
	}, [subject, name, key, reads]);
	if (!file) return;
	const newest = Math.max(
		0,
		...file.memory.data.result.map(({ values }) => values.at(-1)?.[0] ?? 0),
	);
	if (
		Date.now() - newest * 1000 >
		(name.endsWith("d") ? STALE_DAYS_MS : STALE_MS)
	)
		return;
	const points = toPoints(file, matches);
	const last = points.at(-1);
	if (!last) return;
	// An instance that stopped keeps its place in time instead of ending the chart.
	if (last.time < newest * 1000) points.push({ time: newest * 1000 });
	return { points, range: name === "5m" ? SHORT_RANGE : range };
}

/** The stored usage of the chosen project, or of all of them. */
export function useProjectPast(
	range: TimeRange,
	threads: number | undefined,
): Past | undefined {
	const { scope } = useProjectScope();
	const past = useStored(
		"projects",
		range,
		({ project }) => !!scope.allProjects || project === scope.project,
	);
	return (
		past && {
			...past,
			// The charts show the processor as a share of all host threads.
			points: past.points.map(({ cpu, ...point }) => ({
				...point,
				cpu: cpu === undefined || !threads ? undefined : (cpu / threads) * 100,
			})),
		}
	);
}

/** The stored usage of one instance. */
export const useInstancePast = (
	range: TimeRange,
	instance: { project: string; name: string },
): Past | undefined =>
	useStored(
		"instances",
		range,
		({ project, name }) =>
			project === instance.project && name === instance.name,
	);
