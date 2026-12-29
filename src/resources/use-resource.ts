// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useCallback, useEffect, useState } from "react";
import type { ResourceScope } from "../../shared/data/src/index.ts";
import { useProjectScope } from "../../shared/state/src/index.ts";

type State<T> = { key?: string; data?: T; error?: string };

/** Reads on mount, on project change and on refresh. The reader must be a stable function. */
export function useResource<T>(
	read: (scope: ResourceScope, signal: AbortSignal) => Promise<T>,
) {
	const { scope } = useProjectScope();
	const { allProjects, project } = scope;
	const key = allProjects ? "*" : `project:${project}`;
	const [state, setState] = useState<State<T>>({});
	const [turn, setTurn] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: turn asks for another read.
	useEffect(() => {
		const abort = new AbortController();
		read(
			allProjects ? { allProjects: true } : { project: project as string },
			abort.signal,
		).then(
			(data) => {
				if (!abort.signal.aborted) setState({ key, data });
			},
			(cause) => {
				if (abort.signal.aborted) return;
				const error = cause instanceof Error ? cause.message : String(cause);
				setState((current) => ({
					key,
					data: current.key === key ? current.data : undefined,
					error,
				}));
			},
		);
		return () => abort.abort();
	}, [read, key, allProjects, project, turn]);
	const refresh = useCallback(() => setTurn((value) => value + 1), []);
	// Rows from another project are never shown under the new one.
	const current: State<T> = state.key === key ? state : {};
	return { data: current.data, error: current.error, refresh };
}
