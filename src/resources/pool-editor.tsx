// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { path } from "@/create/api";
import type { Pool } from "./api.ts";
import { Definition } from "./editing/definition.tsx";
import { useKeys } from "./editing/keys.ts";

export function PoolEditor({ pool, refresh }: { pool: Pool; refresh(): void }) {
	const keys = useKeys(`storage_${pool.driver}`);
	return (
		<Definition<Pick<Pool, "description" | "config">>
			url={path(["storage-pools", pool.name])}
			partial
			writable={["description", "config"]}
			keys={keys}
			hidden={(key) => key.startsWith("volatile.")}
			onSaved={refresh}
		/>
	);
}
