// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import {
	allocatedTime,
	instanceKey,
	measure,
	POLL_INTERVAL_MS,
	type Sample,
	useMonitor,
} from "@/monitoring/monitor";
import type { InstanceDetail } from "./api.ts";

type Counters = NonNullable<Parameters<typeof measure>[0]>;

export interface Point {
	time: number;
	cpu?: number;
	memory?: number;
	disk?: number;
	received?: number;
	sent?: number;
}

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const STORAGE_KEY = "incus-ui:instance-minutes:v1";
const fields = ["cpu", "memory", "disk", "received", "sent"] as const;

const histories = new Map<string, { points: Point[]; counters?: Counters }>();

export const rootDisk = (instance: InstanceDetail) => {
	const found = Object.entries(instance.expanded_devices ?? {}).find(
		([, device]) => device.type === "disk" && device.path === "/",
	);
	const usage = found && instance.state?.disk?.[found[0]];
	return usage && usage.usage >= 0 ? usage : undefined;
};

/** One average per minute; a minute measured again replaces what was saved of it. */
export function averageMinutes(saved: Point[], points: Point[]): Point[] {
	const groups = new Map<number, Point[]>();
	for (const point of points) {
		const time = Math.floor(point.time / MINUTE_MS) * MINUTE_MS;
		groups.set(time, [...(groups.get(time) ?? []), point]);
	}
	const byTime = new Map(saved.map((minute) => [minute.time, minute]));
	for (const [time, group] of groups) {
		const minute: Point = { ...byTime.get(time), time };
		for (const field of fields) {
			const values = group.flatMap((point) => point[field] ?? []);
			if (values.length)
				minute[field] =
					values.reduce((sum, value) => sum + value, 0) / values.length;
		}
		byTime.set(time, minute);
	}
	return [...byTime.values()].sort((a, b) => a.time - b.time);
}

/** The last day of every instance opened in this browser. */
function readSaved(): Record<string, Point[]> {
	try {
		const saved: unknown = JSON.parse(
			localStorage.getItem(STORAGE_KEY) ?? "{}",
		);
		if (!saved || typeof saved !== "object") return {};
		const oldest = Date.now() - DAY_MS;
		return Object.fromEntries(
			Object.entries(saved).flatMap(([key, minutes]) => {
				const recent = Array.isArray(minutes)
					? minutes.filter((minute) => minute?.time > oldest)
					: [];
				return recent.length ? [[key, recent]] : [];
			}),
		);
	} catch {
		return {};
	}
}

function save(key: string, points: Point[]): Point[] {
	const all = readSaved();
	const minutes = averageMinutes(all[key] ?? [], points);
	try {
		localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({ ...all, [key]: minutes }),
		);
	} catch {
		// Charts still work in memory when storage is blocked or full.
	}
	return minutes;
}

/** What the rest of the application measured of this instance before its page opened. */
const seenBefore = (history: Sample[], key: string, time: number): Point[] =>
	history.flatMap((sample) => {
		const usage = sample.usage[key];
		return usage && sample.time < time
			? [
					{
						time: sample.time,
						cpu: usage.cpuLoad,
						memory: usage.memory,
						received: usage.received,
						sent: usage.sent,
					},
				]
			: [];
	});

/**
 * Stored usage completed with the disk, which Incus leaves out of its metrics.
 * It ends with the stored points, so every chart covers the same time.
 */
export function withDisk(stored: Point[], seen: Point[]): Point[] {
	const end = stored.at(-1)?.time ?? 0;
	return [
		...seen.flatMap(({ time, disk }) => (time < end ? [{ time, disk }] : [])),
		...stored,
	].sort((a, b) => a.time - b.time);
}

/** What this browser measured of an instance, for when nothing else keeps its history. */
export function useHistory(instance: InstanceDetail) {
	const key = instanceKey(instance);
	const { history } = useMonitor();
	const [points, setPoints] = useState(() => histories.get(key)?.points ?? []);
	const [minutes, setMinutes] = useState(() => readSaved()[key] ?? []);
	useEffect(() => {
		const time = Date.now();
		const saved = histories.get(key) ?? { points: [] };
		const last = saved.points.at(-1);
		if (last && time - last.time < POLL_INTERVAL_MS / 2) return;
		const { state } = instance;
		let counters: Counters | undefined;
		if (instance.status === "Running" && state?.cpu) {
			let received = 0;
			let sent = 0;
			for (const device of Object.values(state.network ?? {})) {
				if (device.type === "loopback") continue;
				received += device.counters.bytes_received;
				sent += device.counters.bytes_sent;
			}
			counters = {
				time,
				cpu: state.cpu.usage,
				allocated: allocatedTime(instance),
				received,
				sent,
			};
		}
		const rates = measure(saved.counters, counters, undefined);
		const next = [
			...saved.points,
			{
				time,
				cpu: rates.cpuLoad,
				memory: counters ? state?.memory?.usage : undefined,
				disk: rootDisk(instance)?.usage,
				received: rates.received,
				sent: rates.sent,
			},
		].slice(-360);
		histories.set(key, { points: next, counters });
		setPoints(next);
		setMinutes(save(key, next));
	}, [instance, key]);
	const recent = [
		...seenBefore(history, key, points[0]?.time ?? Number.POSITIVE_INFINITY),
		...points,
	];
	return {
		latest: points.at(-1),
		measured: points.length,
		recent,
		minutes: averageMinutes(minutes, recent),
	};
}
