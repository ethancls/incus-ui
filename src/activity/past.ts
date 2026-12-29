// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import type { MinuteAverage } from "@/monitoring/monitor";
import { useProjectScope } from "../../shared/state/src/index.ts";
import {
	type HistoryFile,
	type HistoryRange,
	type HistorySeries,
	isEnabled,
	readHistoryFile,
} from "./history-api.ts";

const REFRESH_MS = 60_000;

export function toMinutes(
	file: HistoryFile,
	threads: number | undefined,
	project?: string,
): MinuteAverage[] {
	const byTime = new Map<number, MinuteAverage>();
	const add = (series: HistorySeries, scale: number) => {
		for (const { metric, values } of file[series].data.result) {
			if (project && metric.project !== project) continue;
			for (const [seconds, value] of values) {
				const time = seconds * 1000;
				const point = byTime.get(time) ?? { time, samples: 1 };
				point[series] = (point[series] ?? 0) + Number(value) * scale;
				byTime.set(time, point);
			}
		}
	};
	// The charts show CPU as a share of all host threads.
	if (threads) add("cpu", 100 / threads);
	add("memory", 1);
	add("received", 1);
	add("sent", 1);
	return [...byTime.values()].sort((a, b) => a.time - b.time);
}

/** This browser's minutes, completed by Prometheus when history is enabled. */
export function usePast(
	range: HistoryRange,
	minutes: MinuteAverage[],
	threads: number | undefined,
): MinuteAverage[] {
	const { scope } = useProjectScope();
	const [file, setFile] = useState<HistoryFile>();
	useEffect(() => {
		const abort = new AbortController();
		const read = async () => {
			try {
				const next = (await isEnabled(abort.signal))
					? await readHistoryFile(range, abort.signal)
					: undefined;
				if (!abort.signal.aborted) setFile(next);
			} catch {
				// The charts keep what this browser measured.
				if (!abort.signal.aborted) setFile(undefined);
			}
		};
		void read();
		const timer = setInterval(() => void read(), REFRESH_MS);
		return () => {
			abort.abort();
			clearInterval(timer);
		};
	}, [range]);
	if (!file) return minutes;
	const stored = toMinutes(
		file,
		threads,
		scope.allProjects ? undefined : scope.project,
	);
	const start = stored[0]?.time;
	const end = stored.at(-1)?.time;
	if (start === undefined || end === undefined) return minutes;
	return [
		...minutes.filter(({ time }) => time < start),
		...stored,
		...minutes.filter(({ time }) => time > end),
	];
}
