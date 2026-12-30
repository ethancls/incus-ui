// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useSyncExternalStore } from "react";
import { type TimeRange, timeRanges } from "@/monitoring/usage-bars";
import { useProjectScope } from "../../shared/state/src/index.ts";
import {
	type HistoryFile,
	type HistoryRange,
	type HistorySeries,
	type HistorySubject,
	isEnabled,
	readHistoryFile,
} from "./history-api.ts";

const REFRESH_MS = 60_000;
/** Prometheus measures and writes the shortest range this often. */
const SHORT_REFRESH_MS = 15_000;
/** Older than this, Prometheus has stopped and this browser knows better. */
const STALE_MS = 5 * 60_000;

/** One bar for each measurement, so that none stays empty between two. */
const SHORT_RANGE: TimeRange = {
	...timeRanges[0],
	width: SHORT_REFRESH_MS,
	count: 20,
	major: 4,
};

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

/** What Prometheus stored, or nothing when history is off, stopped or out of reach. */
function useStored(
	subject: HistorySubject,
	range: TimeRange,
	matches: Parameters<typeof toPoints>[1],
): Past | undefined {
	const name: HistoryRange =
		range === timeRanges[0] ? "5m" : range === timeRanges[1] ? "1h" : "24h";
	const key = `${subject}/${name}`;
	const file = useSyncExternalStore(subscribe, () => files.get(key));
	useEffect(() => {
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
	}, [subject, name, key]);
	if (!file) return;
	const newest = Math.max(
		0,
		...file.memory.data.result.map(({ values }) => values.at(-1)?.[0] ?? 0),
	);
	if (Date.now() - newest * 1000 > STALE_MS) return;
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
