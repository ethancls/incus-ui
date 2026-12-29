// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { Field } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import {
	clusterAddress,
	enableClustering,
	forgetClustering,
	readClustering,
} from "./api.ts";
import { FormDialog } from "./form.tsx";

/** Offered only on a single server that already listens on one address, so the API stays reachable. */
export function EnableClustering() {
	const { data, refresh } = useLoad("clustering", readClustering);
	const [open, setOpen] = useState(false);
	if (!data || data.clustered || !clusterAddress(data.address)) return null;
	return (
		<>
			<button type="button" className="control" onClick={() => setOpen(true)}>
				Enable clustering
			</button>
			{open && (
				<FormDialog
					title="Enable clustering"
					submit="Enable"
					onClose={() => setOpen(false)}
					onSubmit={async (form) => {
						await enableClustering(String(form.get("name")));
						forgetClustering();
						refresh();
					}}
				>
					<Field label="Member name">
						<input
							name="name"
							required
							defaultValue={data.name}
							className="input"
						/>
					</Field>
					<p className="text-muted-foreground">
						Members reach this server at {data.address}. Leaving a cluster later
						resets the server.
					</p>
				</FormDialog>
			)}
		</>
	);
}
