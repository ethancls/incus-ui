// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

export interface ReadErrorEntry {
	id: string;
	message: string;
	stale: boolean;
	retry?: () => void;
}

let entries: ReadErrorEntry[] = [];
let snapshot: readonly ReadErrorEntry[] = [];
const listeners = new Set<() => void>();

function publish(): void {
	snapshot = entries;
	for (const listener of listeners) listener();
}

export function reportReadError(entry: ReadErrorEntry): void {
	const index = entries.findIndex((item) => item.id === entry.id);
	if (index >= 0) {
		const current = entries[index];
		if (current.message === entry.message && current.stale === entry.stale)
			return;
		entries = [...entries];
		entries[index] = entry;
	} else {
		entries = [...entries, entry];
	}
	publish();
}

export function clearReadError(id: string): void {
	if (!entries.some((item) => item.id === id)) return;
	entries = entries.filter((item) => item.id !== id);
	publish();
}

export function subscribeReadErrors(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export const getReadErrors = (): readonly ReadErrorEntry[] => snapshot;
