// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { Operation, Requestor, Warning } from "./api.ts";
import type { LiveEvent } from "./stream.ts";

export type State = "running" | "done" | "failed" | "cancelled" | "info";

interface Common {
	key: string;
	time: number;
	project?: string;
	state: State;
}

export type Entry = Common &
	(
		| {
				kind: "operation";
				operation: Operation;
				/** What Incus recorded while the operation ran; the only source of who. */
				events: LiveEvent[];
				requestor?: Requestor;
		  }
		| { kind: "change"; event: LiveEvent }
		| { kind: "log"; event: LiveEvent }
		| { kind: "warning"; warning: Warning }
	);

export const targets = ({ resources }: Operation) => [
	...new Set(Object.values(resources ?? {}).flat()),
];

/** How close to the start or the end of an operation its event is recorded. */
const NEAR_MS = 3000;

const pathOf = (path: string) => new URL(path, "http://incus").pathname;

function belongs(event: LiveEvent, operation: Operation): boolean {
	if (event.project && operation.project && event.project !== operation.project)
		return false;
	const near = [operation.created_at, operation.updated_at].some(
		(time) => Math.abs(event.time - Date.parse(time)) <= NEAR_MS,
	);
	if (!near || !event.source) return false;
	const source = pathOf(event.source);
	return targets(operation).some((target) => {
		const path = pathOf(target);
		return source === path || source.startsWith(`${path}/`);
	});
}

/** Named only when every matching event agrees; Incus gives operations no author. */
function agreed(events: LiveEvent[]): Requestor | undefined {
	const [first, ...others] = events.flatMap(({ requestor }) => requestor ?? []);
	return others.every(({ username }) => username === first?.username)
		? first
		: undefined;
}

const stateOf = ({ status_code }: Operation): State =>
	status_code < 200
		? "running"
		: status_code === 400
			? "failed"
			: status_code === 401
				? "cancelled"
				: "done";

/** Everything known, newest first; an event matched to an operation is not repeated. */
export function buildEntries({
	operations = [],
	events = [],
	logs = [],
	warnings = [],
}: {
	operations?: Operation[];
	events?: LiveEvent[];
	logs?: LiveEvent[];
	warnings?: Warning[];
}): Entry[] {
	const changes = events.filter(({ type }) => type === "lifecycle");
	// An event goes to the operation it is closest to, when several could claim it.
	const nearest = new Map<LiveEvent, string>();
	for (const event of changes) {
		let best: { id: string; near: number } | undefined;
		for (const operation of operations) {
			if (!belongs(event, operation)) continue;
			const near = Math.min(
				Math.abs(event.time - Date.parse(operation.created_at)),
				Math.abs(event.time - Date.parse(operation.updated_at)),
			);
			if (!best || near < best.near) best = { id: operation.id, near };
		}
		if (best) nearest.set(event, best.id);
	}
	const entries: Entry[] = operations.map((operation) => {
		const matched = changes.filter(
			(event) => nearest.get(event) === operation.id,
		);
		return {
			kind: "operation",
			key: `operation:${operation.id}`,
			time: Date.parse(operation.created_at),
			project: operation.project,
			state: stateOf(operation),
			operation,
			events: matched,
			requestor: agreed(matched),
		};
	});
	for (const event of changes)
		if (!nearest.has(event))
			entries.push({
				kind: "change",
				key: `change:${event.id}`,
				time: event.time,
				project: event.project,
				state: "done",
				event,
			});
	for (const event of logs)
		if (event.type === "logging")
			entries.push({
				kind: "log",
				key: `log:${event.id}`,
				time: event.time,
				project: event.project,
				state: /^(error|fatal|panic)$/.test(event.level ?? "")
					? "failed"
					: "info",
				event,
			});
	for (const warning of warnings)
		entries.push({
			kind: "warning",
			key: `warning:${warning.uuid}`,
			time: Date.parse(warning.last_seen_at),
			project: warning.project || undefined,
			state: "info",
			warning,
		});
	return entries.sort((a, b) => b.time - a.time);
}

/** Splits newest-first entries at midnight, local time. */
export function byDay(entries: Entry[]): { day: number; entries: Entry[] }[] {
	const days: { day: number; entries: Entry[] }[] = [];
	for (const entry of entries) {
		const day = new Date(entry.time).setHours(0, 0, 0, 0);
		const last = days.at(-1);
		if (last?.day === day) last.entries.push(entry);
		else days.push({ day, entries: [entry] });
	}
	return days;
}

/** A task Incus ran for itself: it went well, names no object and nobody. */
const isRoutine = (entry: Entry) =>
	entry.kind === "operation" &&
	entry.state === "done" &&
	!entry.events.length &&
	!entry.requestor &&
	!targets(entry.operation).length;

/** Routine tasks in a row share one place; everything else keeps its own. */
export function stackRoutine(entries: Entry[]): Entry[][] {
	const stacks: Entry[][] = [];
	for (const entry of entries) {
		const last = stacks.at(-1);
		if (last?.[0] && isRoutine(entry) && isRoutine(last[0])) last.push(entry);
		else stacks.push([entry]);
	}
	return stacks;
}
