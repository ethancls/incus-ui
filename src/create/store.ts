// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useRef, useSyncExternalStore } from "react";

export type CreateKind =
	| "instance"
	| "image"
	| "profile"
	| "network"
	| "pool"
	| "volume"
	| "bucket"
	| "iso"
	| "project";

export interface CreateRequest {
	kind: CreateKind;
	type?: "container" | "virtual-machine";
}

let current: CreateRequest | undefined;
const listeners = new Set<() => void>();
const created = new Set<() => void>();

function set(next: CreateRequest | undefined) {
	current = next;
	for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};

export const openCreate = (request: CreateRequest) => set(request);
export const closeCreate = () => set(undefined);
export const isCreating = () => !!current;
export const useCreateRequest = () =>
	useSyncExternalStore(subscribe, () => current);

/** Tells mounted lists that Incus has something new. */
export function announceCreated() {
	for (const listener of created) listener();
}

export function useOnCreated(action: (() => void) | undefined) {
	const latest = useRef(action);
	useEffect(() => {
		latest.current = action;
	});
	useEffect(() => {
		const listener = () => latest.current?.();
		created.add(listener);
		return () => {
			created.delete(listener);
		};
	}, []);
}
