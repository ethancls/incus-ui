// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Field } from "@/instance/ui";
import { ClusterIcon } from "@/layout/icons";
import {
	clusterAddress,
	enableClustering,
	forgetClustering,
	type Standalone,
} from "./api.ts";
import { DrawerForm } from "./form.tsx";

/** Standalone state of the Cluster page: offered only when this server listens on one concrete address. */
export function EnableClustering({
	server,
	onEnabled,
}: {
	server: Standalone;
	onEnabled(): void;
}) {
	const t = useT();
	const [open, setOpen] = useState(false);
	const ready = clusterAddress(server.address);
	const reason = !server.address
		? t("core.https_address is not set on this server.")
		: t(
				"core.https_address ({address}) must name one reachable address, not a wildcard.",
				{ address: server.address },
			);
	return (
		<>
			<section className="mx-auto flex max-w-md flex-col items-center text-center">
				<ClusterIcon className="size-9 text-(--faint-text)" />
				<h2 className="mt-4 text-[15px] font-medium text-foreground">
					{t("This server is not part of a cluster")}
				</h2>
				<p className="mt-1.5 text-sm text-balance text-muted-foreground">
					{t(
						"A cluster ties several servers together so they share instances, storage pools and networks.",
					)}
				</p>
				{ready ? (
					<button
						type="button"
						className="primary mt-5"
						onClick={() => setOpen(true)}
					>
						{t("Enable clustering")}
					</button>
				) : (
					<p className="mt-4 text-[13px] text-muted-foreground">
						{t("Clustering cannot be enabled yet:")} {reason}
					</p>
				)}
			</section>
			{open && (
				<DrawerForm
					title={t("Enable clustering")}
					submit={t("Enable")}
					onClose={() => setOpen(false)}
					onSubmit={async (form) => {
						await enableClustering(String(form.get("name")));
						forgetClustering();
						onEnabled();
					}}
				>
					<Field label={t("Member name")}>
						<input
							name="name"
							required
							defaultValue={server.name}
							className="input"
						/>
					</Field>
					<p className="text-muted-foreground">
						{t("Members reach this server at")} {server.address}
						{t(". Leaving a cluster later resets the server.")}
					</p>
				</DrawerForm>
			)}
		</>
	);
}
