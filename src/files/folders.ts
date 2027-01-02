// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { message } from "@/instance/api";
import {
	check,
	type FileSource,
	folderOf,
	follow,
	join,
	type Place,
	resolve,
	stat,
} from "./source.ts";

export interface Entry {
	name: string;
	type?: string;
	mode?: string;
	uid?: number;
	gid?: number;
	size?: number;
}

export interface Folder {
	/** Folders first, then by name once everything is known. */
	entries?: Entry[];
	/** Whether every entry was looked at. */
	ready: boolean;
	error?: string;
	/** What the address really stands for: a file, or the folder behind a link. */
	moved?: Place;
}

type Names = Map<number, string>;

const parseNames = (text: string): Names =>
	new Map(
		text
			.split("\n")
			.map((line) => line.split(":"))
			.filter((parts) => parts.length >= 3)
			.map(([name, , id]) => [Number(id), name ?? ""] as const)
			.filter(([id, name]) => Number.isFinite(id) && !!name),
	);

const order = new Intl.Collator(undefined, { numeric: true });

const sort = (entries: Entry[]) =>
	entries.sort(
		(a, b) =>
			Number(b.type === "directory") - Number(a.type === "directory") ||
			order.compare(a.name, b.name),
	);

/** How many entries are asked about at once. */
const AT_ONCE = 12;
/** A big folder is drawn a few times while it is read, not once per entry. */
const DRAWN_EVERY = 120;

/** The folders read so far, shared by the list and by the tree beside an open file. */
export class Folders {
	/** Replaced at each change, never changed in place. */
	state: {
		all: ReadonlyMap<string, Folder>;
		owners: { users?: Names; groups?: Names };
	} = { all: new Map(), owners: {} };
	#source: FileSource;
	#abort = new AbortController();
	#queue: (() => Promise<void>)[] = [];
	#running = 0;
	#listeners = new Set<() => void>();
	#named = false;

	constructor(source: FileSource) {
		this.#source = source;
	}

	subscribe = (listener: () => void) => {
		this.#listeners.add(listener);
		return () => {
			this.#listeners.delete(listener);
		};
	};

	#publish(next: Partial<Folders["state"]>) {
		this.state = { ...this.state, ...next };
		for (const listener of this.#listeners) listener();
	}

	#put(path: string, folder: Folder) {
		this.#publish({ all: new Map(this.state.all).set(path, folder) });
	}

	/** Stops reading; what was left half read is read again when it is asked for. */
	pause() {
		this.#abort.abort();
		this.#abort = new AbortController();
		this.#queue = [];
		this.#named = !!this.state.owners.users;
		this.#publish({
			all: new Map([...this.state.all].filter(([, { ready }]) => ready)),
		});
	}

	#work() {
		while (this.#running < AT_ONCE) {
			const next = this.#queue.shift();
			if (!next) return;
			this.#running++;
			void next().finally(() => {
				this.#running--;
				this.#work();
			});
		}
	}

	/** Names come from the files themselves; a VM without agent keeps its numbers. */
	async #readNames(signal: AbortSignal) {
		if (this.#named || !this.#source.named) return;
		this.#named = true;
		const read = async (path: string) =>
			parseNames(
				await (
					await check(
						await fetch(this.#source.url(path), {
							credentials: "include",
							cache: "no-store",
							signal,
						}),
					)
				).text(),
			);
		try {
			const [users, groups] = await Promise.all([
				read("/etc/passwd"),
				read("/etc/group"),
			]);
			this.#publish({ owners: { users, groups } });
		} catch {
			// What was stopped may already be asked again.
			if (!signal.aborted) this.#named = false;
		}
	}

	/** Reads a folder, or reads it again under what is shown of it. */
	async read(path: string): Promise<void> {
		const { signal } = this.#abort;
		const source = this.#source;
		const before = this.state.all.get(path);
		void this.#readNames(signal);
		try {
			if (path !== "/") {
				const found = await stat(source, path, signal);
				if (found.type !== "directory") {
					const end =
						found.type === "symlink"
							? await follow(source, path, signal)
							: found;
					this.#put(path, {
						ready: true,
						moved:
							end.type === "directory" ? { path: end.path } : { file: path },
					});
					return;
				}
			}
			const response = await check(
				await fetch(source.url(path), {
					credentials: "include",
					cache: "no-store",
					signal,
				}),
			);
			const names = ((await response.json()).metadata ?? []) as string[];
			const known = new Map(
				before?.entries?.map((entry) => [entry.name, entry]),
			);
			for (const name of known.keys())
				if (!names.includes(name)) known.delete(name);
			for (const name of names) if (!known.has(name)) known.set(name, { name });
			let left = names.length;
			let timer: ReturnType<typeof setTimeout> | undefined;
			const draw = () => {
				timer = undefined;
				if (signal.aborted) return;
				this.#put(path, {
					entries: sort([...known.values()]),
					ready: left === 0 || !!before?.ready,
				});
			};
			draw();
			// What was asked last is what the person looks at.
			this.#queue.unshift(
				...names.map((name) => async () => {
					if (signal.aborted) return;
					try {
						const { type, mode, uid, gid, size } = await stat(
							source,
							join(path, name),
							signal,
						);
						known.set(name, {
							name,
							type,
							mode,
							uid,
							gid,
							size: type === "file" ? size : undefined,
						});
					} catch {
						// The entry stays with its name only.
					}
					left--;
					if (left === 0) {
						clearTimeout(timer);
						draw();
					} else timer ??= setTimeout(draw, DRAWN_EVERY);
				}),
			);
			this.#work();
		} catch (cause) {
			if (signal.aborted) return;
			this.#put(path, {
				entries: before?.entries,
				ready: true,
				error: message(cause),
			});
		}
	}
}

let last: { key: string; folders: Folders } | undefined;

/** The folders of a source, kept while the person stays with it. */
export function foldersOf(source: FileSource): Folders {
	if (last?.key !== source.key)
		last = { key: source.key, folders: new Folders(source) };
	return last.folders;
}

/** The owner of a file, by name when it is known. */
export function ownerOf(
	{ users, groups }: Folders["state"]["owners"],
	{ uid, gid }: Pick<Entry, "uid" | "gid">,
): string | undefined {
	if (uid === undefined || gid === undefined) return undefined;
	const user = users?.get(uid) ?? String(uid);
	const group = groups?.get(gid) ?? String(gid);
	return user === group ? user : `${user}:${group}`;
}

/** The files before and after one, in the order of the list. */
export function neighbours(folder: Folder | undefined, file: string) {
	const name = file.slice(file.lastIndexOf("/") + 1);
	const files =
		folder?.entries?.filter(
			(entry) => entry.type === "file" || entry.name === name,
		) ?? [];
	const at = files.findIndex((entry) => entry.name === name);
	const beside = (index: number) => {
		const entry = at < 0 ? undefined : files[index];
		return entry && resolve(folderOf(file), entry.name);
	};
	return { previous: beside(at - 1), next: beside(at + 1) };
}
