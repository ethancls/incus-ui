// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import { message } from "./api.ts";

type State<T> = { key?: string; data?: T; error?: string };

/** Counts presses of a page's refresh button, so every read below it runs again. */
export const RefreshSignal = createContext(0);

/** Reads when the key changes and on refresh, and again every `interval` while the tab is visible. */
export function useLoad<T>(
	key: string,
	read: (signal: AbortSignal) => Promise<T>,
	interval?: number,
) {
	const [state, setState] = useState<State<T>>({});
	const [turn, setTurn] = useState(0);
	const signalled = useContext(RefreshSignal);
	const reader = useRef(read);
	useEffect(() => {
		reader.current = read;
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: turn and signalled ask for another read.
	useEffect(() => {
		const abort = new AbortController();
		let timer: ReturnType<typeof setTimeout>;
		const load = async () => {
			// A page opened in the background still reads what it shows once.
			if (!document.hidden || !interval)
				try {
					const data = await reader.current(abort.signal);
					if (!abort.signal.aborted) setState({ key, data });
				} catch (cause) {
					if (!abort.signal.aborted)
						setState((current) => ({
							key,
							data: current.key === key ? current.data : undefined,
							error: message(cause),
						}));
				}
			if (interval && !abort.signal.aborted) timer = setTimeout(load, interval);
		};
		void load();
		return () => {
			abort.abort();
			clearTimeout(timer);
		};
	}, [key, interval, turn, signalled]);
	const refresh = useCallback(() => setTurn((value) => value + 1), []);
	const current: State<T> = state.key === key ? state : {};
	return { data: current.data, error: current.error, refresh };
}
