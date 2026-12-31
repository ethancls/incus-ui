// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";
import { ConfirmDialog } from "@/layout/controls";

/** Asks before a stop that also deletes: Incus removes an ephemeral instance once it is down. */
export function StopEphemeral({
	instances,
	onClose,
	onConfirm,
}: {
	/** Everything about to stop, ephemeral or not. */
	instances: { name: string; ephemeral?: boolean }[];
	onClose(): void;
	onConfirm(): Promise<unknown> | unknown;
}) {
	const t = useT();
	const [first] = instances;
	const single = instances.length === 1;
	return (
		<ConfirmDialog
			title={
				single
					? t("Stop {name}?", { name: first?.name })
					: t("Stop {length} instances?", { length: instances.length })
			}
			submit={t("Stop")}
			onClose={onClose}
			onConfirm={onConfirm}
		>
			<p className="break-words text-muted-foreground">
				{single
					? t("It is ephemeral: Incus deletes it when it stops.")
					: t("Ephemeral, so deleted when they stop: {names}.", {
							names: instances
								.filter(({ ephemeral }) => ephemeral)
								.map(({ name }) => name)
								.join(", "),
						})}
			</p>
		</ConfirmDialog>
	);
}
