// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useCallback, useEffect, useState } from "react";
import { message } from "@/instance/api";

type State<T> = { data?: T; error?: string };

/** Reads on mount and on refresh, keeping the last answer while reloading. */
export function useLoaded<T>(read: (signal: AbortSignal) => Promise<T>) {
	const [state, setState] = useState<State<T>>({});
	const [turn, setTurn] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: turn asks for another read.
	useEffect(() => {
		const abort = new AbortController();
		read(abort.signal).then(
			(data) => {
				if (!abort.signal.aborted) setState({ data });
			},
			(cause) => {
				if (!abort.signal.aborted)
					setState((current) => ({
						data: current.data,
						error: message(cause),
					}));
			},
		);
		return () => abort.abort();
	}, [read, turn]);
	const refresh = useCallback(() => setTurn((value) => value + 1), []);
	return { ...state, refresh };
}
