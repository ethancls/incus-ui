// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useSyncExternalStore } from "react";
import { type Operation, type Requestor, readOperations } from "./api.ts";
import { isOwnReading, LOGS_ADDRESS } from "./history-api.ts";

export type EventType = "lifecycle" | "logging";

export interface LiveEvent {
	/** Order of arrival in this tab. */
	id: number;
	type: EventType;
	time: number;
	project?: string;
	message: string;
	level?: string;
	source?: string;
	requestor?: Requestor;
	raw: unknown;
}

export interface StreamSnapshot {
	connected: boolean;
	/** When this tab first heard from Incus; nothing older was received. */
	since?: number;
	/** The current connection: when it opened, and the first event it may bring. */
	opened?: { time: number; id: number };
	/** Newest first. */
	events: LiveEvent[];
	/** Newest first; finished ones stay after Incus has forgotten them. */
	operations?: Operation[];
	/** Failed operations nobody has looked at yet. */
	unseen: number;
	error?: string;
}

const EVENT_LIMIT = 500;
const OPERATION_LIMIT = 200;
const PUBLISH_MS = 250;

export const isRunning = (operation: Operation) => operation.status_code < 200;
export const hasFailed = (operation: Operation) =>
	operation.status_code === 400;

type Wire = {
	type: EventType | "operation";
	timestamp?: string;
	project?: string;
	metadata: Record<string, unknown>;
};

function toEvent(wire: Wire & { type: EventType }, id: number): LiveEvent {
	const { type, metadata, project } = wire;
	const text = (key: string) => String(metadata[key] ?? "");
	const context = (metadata.context ?? {}) as Record<string, unknown>;
	return {
		id,
		type,
		project: project || (context.project as string | undefined),
		time: Date.parse(wire.timestamp ?? "") || Date.now(),
		message: type === "lifecycle" ? text("action") : text("message"),
		level: type === "logging" ? text("level") : undefined,
		source:
			type === "lifecycle"
				? text("source")
				: Object.entries(context)
						.map(([key, value]) => `${key}=${String(value)}`)
						.join(" "),
		requestor: metadata.requestor as Requestor | undefined,
		raw: wire,
	};
}

/** One WebSocket to Incus, open while someone listens or for good. */
class Feed {
	#snapshot: StreamSnapshot = { connected: false, events: [], unseen: 0 };
	#listeners = new Set<() => void>();
	#events: LiveEvent[] = [];
	#operations = new Map<string, Operation>();
	#socket?: WebSocket;
	#retry?: ReturnType<typeof setTimeout>;
	#flush?: ReturnType<typeof setTimeout>;
	#attempt = 0;
	#next = 0;
	#loaded = false;
	#watching = 0;
	#failed = new Set<string>();
	readonly #types: string;
	readonly #keep: boolean;

	constructor(types: string, keep: boolean) {
		this.#types = types;
		this.#keep = keep;
	}

	getSnapshot = () => this.#snapshot;

	subscribe = (listener: () => void) => {
		this.#listeners.add(listener);
		if (!this.#socket && !this.#retry) this.#connect();
		return () => {
			this.#listeners.delete(listener);
			if (this.#listeners.size || this.#keep) return;
			clearTimeout(this.#retry);
			this.#retry = undefined;
			const socket = this.#socket;
			this.#socket = undefined;
			socket?.close();
			this.#events = [];
			this.#snapshot = { connected: false, events: [], unseen: 0 };
		};
	};

	/** While the operation list is on screen, failures count as seen. */
	watch = () => {
		this.#watching++;
		this.#failed.clear();
		this.#publish({ unseen: 0 });
		return () => {
			this.#watching--;
		};
	};

	refresh = async () => {
		try {
			const listed = await readOperations();
			const ids = new Set(listed.map((operation) => operation.id));
			// A running operation Incus no longer knows ended while we were away.
			for (const operation of this.#operations.values())
				if (isRunning(operation) && !ids.has(operation.id))
					this.#operations.delete(operation.id);
			for (const operation of listed) this.#record(operation);
			this.#loaded = true;
			this.#publish({ error: undefined });
		} catch (cause) {
			this.#loaded = true;
			this.#publish({
				error: cause instanceof Error ? cause.message : String(cause),
			});
		}
	};

	#record(operation: Operation) {
		// Reading the kept logs takes a command, which is not activity either.
		if (String(operation.metadata?.command).includes(LOGS_ADDRESS)) return;
		const known = this.#operations.get(operation.id);
		if (known && !isRunning(known) && isRunning(operation)) return;
		this.#operations.set(operation.id, {
			...operation,
			project: operation.project || known?.project,
		});
		if (
			hasFailed(operation) &&
			(!known || !hasFailed(known)) &&
			!this.#watching
		)
			this.#failed.add(operation.id);
		if (this.#operations.size <= OPERATION_LIMIT) return;
		const oldest = [...this.#operations.values()].find(
			(item) => !isRunning(item),
		);
		if (oldest) this.#operations.delete(oldest.id);
	}

	#publish(change: Partial<StreamSnapshot> = {}) {
		clearTimeout(this.#flush);
		this.#flush = undefined;
		this.#snapshot = {
			...this.#snapshot,
			events: this.#events,
			operations: this.#loaded
				? [...this.#operations.values()].sort((a, b) =>
						b.created_at.localeCompare(a.created_at),
					)
				: undefined,
			unseen: this.#failed.size,
			...change,
		};
		for (const listener of this.#listeners) listener();
	}

	#connect() {
		const url = new URL("/1.0/events", location.origin);
		url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
		url.searchParams.set("all-projects", "true");
		url.searchParams.set("type", this.#types);
		const socket = new WebSocket(url);
		this.#socket = socket;
		socket.onopen = () => {
			if (this.#socket !== socket) return;
			this.#attempt = 0;
			this.#publish({
				connected: true,
				since: this.#snapshot.since ?? Date.now(),
				opened: { time: Date.now(), id: this.#next },
			});
			if (this.#types.includes("operation")) void this.refresh();
		};
		socket.onmessage = ({ data }) => {
			if (this.#socket !== socket) return;
			const wire = JSON.parse(String(data)) as Wire;
			if (!wire.metadata) return;
			// Charts read the history container every minute; that is not activity.
			if (isOwnReading(wire.metadata)) return;
			if (wire.type === "operation") {
				// Kept as operations only, so progress updates push no change out.
				this.#record({
					...(wire.metadata as unknown as Operation),
					project: wire.project,
				});
				this.#flush ??= setTimeout(() => this.#publish(), PUBLISH_MS);
				return;
			}
			this.#events = [
				toEvent({ ...wire, type: wire.type }, this.#next++),
				...this.#events,
			].slice(0, EVENT_LIMIT);
			this.#flush ??= setTimeout(() => this.#publish(), PUBLISH_MS);
		};
		socket.onclose = () => {
			if (this.#socket !== socket) return;
			this.#socket = undefined;
			this.#publish({ connected: false });
			if (!this.#loaded && this.#types.includes("operation"))
				void this.refresh();
			this.#retry = setTimeout(
				() => {
					this.#retry = undefined;
					this.#connect();
				},
				Math.min(30_000, 500 * 2 ** Math.min(this.#attempt++, 6)),
			);
		};
	}
}

/** Kept from the first page load: Incus forgets finished operations quickly. */
const activity = new Feed("lifecycle,operation", true);
/** Logs are heavy and restricted, so they flow only while being read. */
const logs = new Feed("logging", false);

export function useActivity() {
	const snapshot = useSyncExternalStore(
		activity.subscribe,
		activity.getSnapshot,
	);
	return { ...snapshot, refresh: activity.refresh, watch: activity.watch };
}

export const useUnseenFailures = () =>
	useSyncExternalStore(activity.subscribe, () => activity.getSnapshot().unseen);

const idle = () => () => {};

export const useLogs = (enabled: boolean) =>
	useSyncExternalStore(enabled ? logs.subscribe : idle, logs.getSnapshot);
