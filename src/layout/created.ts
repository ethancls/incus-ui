// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useRef } from "react";

const created = new Set<() => void>();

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
