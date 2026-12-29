// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import { readServerDetails } from "../resources/api.ts";

export interface Environment {
	architectures?: string[];
	storage_supported_drivers?: { name: string; remote: boolean }[];
}

export function useEnvironment() {
	const [environment, setEnvironment] = useState<Environment>();
	useEffect(() => {
		const abort = new AbortController();
		readServerDetails(abort.signal).then(
			({ environment }) => setEnvironment(environment as Environment),
			// The form stays usable and Incus still validates what it receives.
			() => !abort.signal.aborted && setEnvironment({}),
		);
		return () => abort.abort();
	}, []);
	return environment;
}
