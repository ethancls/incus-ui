// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useSyncExternalStore } from "react";
import type { ResourceScope } from "../../shared/data/src/index.ts";
import { useProjectScope } from "../../shared/state/src/index.ts";
import {
	type HostResources,
	type Instance,
	readInstances,
	readPools,
	readResources,
	readServer,
	type ServerInfo,
	type StoragePool,
} from "./api.ts";

export const POLL_INTERVAL_MS = 5000;
const HISTORY_LIMIT = 360;
const HISTORY_AGE_MS = 30 * 60_000;
/** The first reads come quickly because a rate needs two of them. */
const WARM_UP_MS = 1000;
const HOST_POLL_EVERY = 5;

export interface InstanceUsage {
	/** Share of all host threads, from 0 to 100. */
	cpu?: number;
	/** Share of the CPU time this instance may use, from 0 to 100. */
	cpuLoad?: number;
	memory?: number;
	/** Share of the memory this instance may use, from 0 to 100. */
	memoryLoad?: number;
	/** Bytes per second. */
	received?: number;
	sent?: number;
}

export interface Sample extends Required<Pick<InstanceUsage, "memory">> {
	time: number;
	cpu?: number;
	received?: number;
	sent?: number;
	running: number;
	usage: Record<string, InstanceUsage>;
}

/** Averages of one minute, kept for a day in this browser. */
export interface MinuteAverage {
	time: number;
	samples: number;
	cpu?: number;
	memory?: number;
	received?: number;
	sent?: number;
}

export interface MonitorSnapshot {
	instances?: Instance[];
	host?: HostResources;
	pools?: StoragePool[];
	server?: ServerInfo;
	history: Sample[];
	minutes: MinuteAverage[];
	error?: string;
}

const storageKey = (scope: string) => `incus-ui:history:v1:${scope}`;

function restoreHistory(scope: string): Sample[] {
	try {
		const saved: unknown = JSON.parse(
			sessionStorage.getItem(storageKey(scope)) ?? "[]",
		);
		return Array.isArray(saved)
			? saved.filter(
					(sample) =>
						typeof sample?.time === "number" &&
						typeof sample.usage === "object" &&
						sample.time > Date.now() - HISTORY_AGE_MS,
				)
			: [];
	} catch {
		return [];
	}
}

function rememberHistory(scope: string, history: Sample[]): void {
	try {
		sessionStorage.setItem(storageKey(scope), JSON.stringify(history));
	} catch {
		// Charts still work in memory when storage is blocked or full.
	}
}

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const minutesKey = (scope: string) => `incus-ui:minutes:v1:${scope}`;

function restoreMinutes(scope: string): MinuteAverage[] {
	try {
		const saved: unknown = JSON.parse(
			localStorage.getItem(minutesKey(scope)) ?? "[]",
		);
		return Array.isArray(saved)
			? saved.filter(
					(minute) =>
						typeof minute?.time === "number" &&
						typeof minute.samples === "number" &&
						minute.time > Date.now() - DAY_MS,
				)
			: [];
	} catch {
		return [];
	}
}

/** Reads the saved day first, so several open tabs complete each other. */
function recordMinute(
	scope: string,
	known: MinuteAverage[],
	sample: Sample,
): MinuteAverage[] {
	const time = Math.floor(sample.time / MINUTE_MS) * MINUTE_MS;
	const byTime = new Map(known.map((minute) => [minute.time, minute]));
	for (const minute of restoreMinutes(scope)) byTime.set(minute.time, minute);
	const previous = byTime.get(time);
	const samples = (previous?.samples ?? 0) + 1;
	const average = (key: "cpu" | "memory" | "received" | "sent") => {
		const before = previous?.[key];
		const value = sample[key];
		if (before === undefined || value === undefined) return value ?? before;
		return before + (value - before) / samples;
	};
	byTime.set(time, {
		time,
		samples,
		cpu: average("cpu"),
		memory: average("memory"),
		received: average("received"),
		sent: average("sent"),
	});
	const minutes = [...byTime.values()]
		.filter((minute) => minute.time > sample.time - DAY_MS)
		.sort((a, b) => a.time - b.time);
	try {
		localStorage.setItem(minutesKey(scope), JSON.stringify(minutes));
	} catch {
		// Charts still work in memory when storage is blocked or full.
	}
	return minutes;
}

type Counters = {
	time: number;
	cpu: number;
	allocated?: number;
	received: number;
	sent: number;
};

export const instanceKey = ({
	project,
	name,
}: Pick<Instance, "project" | "name">) => `${project}/${name}`;

export const isRunning = (instance: Instance) => instance.status === "Running";

/** Paused with its memory kept: neither running nor stopped. */
export const isFrozen = (instance: Instance) => instance.status === "Frozen";

/** Threads named by limits.cpu: a count such as 4, or a set such as 0-3,8. */
function threadCount(limit: string | undefined): number {
	// Incus gives a virtual machine one processor unless told otherwise.
	if (!limit) return 1;
	if (/^\d+$/.test(limit)) return Number(limit);
	return limit.split(",").reduce((sum, part) => {
		const [first, last = first] = part.split("-").map(Number);
		return sum + last - first + 1;
	}, 0);
}

/** Processor time the instance may use each second, in nanoseconds. */
export function allocatedTime({
	type,
	state,
	expanded_config: config,
}: Pick<Instance, "type" | "state" | "expanded_config">): number | undefined {
	// Incus leaves it at 0 for a virtual machine measured by its agent.
	return (
		state?.cpu?.allocated_time ||
		(type === "virtual-machine"
			? threadCount(config?.["limits.cpu"]) * 1e9
			: undefined)
	);
}

function readCounters(instance: Instance, time: number): Counters | undefined {
	const { state } = instance;
	if (!isRunning(instance) || !state?.cpu) return undefined;
	let received = 0;
	let sent = 0;
	for (const device of Object.values(state.network ?? {})) {
		if (device.type === "loopback") continue;
		received += device.counters.bytes_received;
		sent += device.counters.bytes_sent;
	}
	return {
		time,
		cpu: state.cpu.usage,
		allocated: allocatedTime(instance),
		received,
		sent,
	};
}

export function measure(
	previous: Counters | undefined,
	current: Counters | undefined,
	threads: number | undefined,
): InstanceUsage {
	if (!previous || !current) return {};
	const seconds = (current.time - previous.time) / 1000;
	const rate = (key: "cpu" | "received" | "sent") => {
		const delta = current[key] - previous[key];
		// A restarted instance resets its counters.
		return seconds > 0 && delta >= 0 ? delta / seconds : undefined;
	};
	const cpu = rate("cpu");
	return {
		cpu:
			cpu === undefined || !threads
				? undefined
				: Math.min(100, (cpu / 1e9 / threads) * 100),
		cpuLoad:
			cpu === undefined || !current.allocated
				? undefined
				: Math.min(100, (cpu / current.allocated) * 100),
		received: rate("received"),
		sent: rate("sent"),
	};
}

function total(
	usage: InstanceUsage[],
	key: keyof InstanceUsage,
): number | undefined {
	const values = usage.flatMap((item) => item[key] ?? []);
	return values.length
		? values.reduce((sum, value) => sum + value, 0)
		: undefined;
}

class Monitor {
	#snapshot: MonitorSnapshot;
	#listeners = new Set<() => void>();
	#counters = new Map<string, Counters>();
	#timer?: ReturnType<typeof setTimeout>;
	#abort?: AbortController;
	#polls = 0;
	readonly #scope: ResourceScope;
	readonly #key: string;

	constructor(scope: ResourceScope, key: string) {
		this.#scope = scope;
		this.#key = key;
		this.#snapshot = {
			history: restoreHistory(key),
			minutes: restoreMinutes(key),
		};
	}

	getSnapshot = () => this.#snapshot;

	subscribe = (listener: () => void) => {
		this.#listeners.add(listener);
		if (this.#listeners.size === 1) void this.#poll();
		return () => {
			this.#listeners.delete(listener);
			if (this.#listeners.size) return;
			clearTimeout(this.#timer);
			this.#abort?.abort();
			this.#abort = undefined;
		};
	};

	refresh = () => {
		if (!this.#listeners.size) return;
		clearTimeout(this.#timer);
		this.#abort?.abort();
		void this.#poll();
	};

	#publish(change: Partial<MonitorSnapshot>) {
		this.#snapshot = { ...this.#snapshot, ...change };
		for (const listener of this.#listeners) listener();
	}

	async #poll() {
		const abort = new AbortController();
		this.#abort = abort;
		try {
			if (!document.hidden) await this.#read(abort.signal);
		} catch (error) {
			if (!abort.signal.aborted)
				this.#publish({
					error: error instanceof Error ? error.message : String(error),
				});
		}
		if (!abort.signal.aborted && this.#listeners.size)
			this.#timer = setTimeout(
				() => void this.#poll(),
				this.#polls < 3 ? WARM_UP_MS : POLL_INTERVAL_MS,
			);
	}

	async #read(signal: AbortSignal) {
		if (this.#polls++ % HOST_POLL_EVERY === 0 || !this.#snapshot.host) {
			// Restricted certificates can read instances without reading host details.
			const [host, pools, server] = await Promise.allSettled([
				readResources(signal),
				readPools(signal),
				readServer(signal),
			]);
			signal.throwIfAborted();
			this.#publish({
				...(host.status === "fulfilled" && { host: host.value }),
				...(pools.status === "fulfilled" && { pools: pools.value }),
				...(server.status === "fulfilled" && { server: server.value }),
			});
		}
		const instances = await readInstances(this.#scope, signal);
		signal.throwIfAborted();
		const time = Date.now();
		const threads = this.#snapshot.host?.cpu?.total;
		const next = new Map<string, Counters>();
		const usage: Record<string, InstanceUsage> = {};
		for (const instance of instances) {
			const key = instanceKey(instance);
			const counters = readCounters(instance, time);
			if (counters) next.set(key, counters);
			const memory = isRunning(instance) ? instance.state?.memory : undefined;
			usage[key] = {
				...measure(this.#counters.get(key), counters, threads),
				memory: memory?.usage,
				memoryLoad: memory?.total
					? Math.min(100, (memory.usage / memory.total) * 100)
					: undefined,
			};
		}
		this.#counters = next;
		const values = Object.values(usage);
		const sample: Sample = {
			time,
			cpu: total(values, "cpu"),
			memory: total(values, "memory") ?? 0,
			received: total(values, "received"),
			sent: total(values, "sent"),
			running: instances.filter(isRunning).length,
			usage,
		};
		const history = [...this.#snapshot.history, sample].slice(-HISTORY_LIMIT);
		rememberHistory(this.#key, history);
		this.#publish({
			instances: instances.sort((a, b) =>
				instanceKey(a).localeCompare(instanceKey(b)),
			),
			error: undefined,
			history,
			minutes: recordMinute(this.#key, this.#snapshot.minutes, sample),
		});
	}
}

const monitors = new Map<string, Monitor>();

function monitorFor(scope: ResourceScope): Monitor {
	const key = scope.allProjects ? "*" : `project:${scope.project}`;
	let monitor = monitors.get(key);
	if (!monitor) {
		monitor = new Monitor(scope, key);
		monitors.set(key, monitor);
	}
	return monitor;
}

/** Incus keeps no usage history, so measurements start with this browser. */
export function useMonitor() {
	const { scope } = useProjectScope();
	const monitor = monitorFor(scope);
	const snapshot = useSyncExternalStore(monitor.subscribe, monitor.getSnapshot);
	return { ...snapshot, refresh: monitor.refresh };
}
