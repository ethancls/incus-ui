// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";
import { Dialog } from "@/layout/controls";

/** Asks what to do with a file that something else wrote to meanwhile. */
export function ChangedDialog({
	onKeep,
	onReload,
	onOverwrite,
}: {
	onKeep(): void;
	onReload(): void;
	onOverwrite(): void;
}) {
	const t = useT();
	return (
		<Dialog
			title={t("This file changed on the server")}
			keepOnOutsidePress
			onClose={onKeep}
			footer={
				<>
					<button type="button" className="control" onClick={onKeep}>
						{t("Keep editing")}
					</button>
					<button type="button" className="control" onClick={onReload}>
						{t("Reload")}
					</button>
					<button
						type="button"
						className="control text-destructive!"
						onClick={onOverwrite}
					>
						{t("Overwrite")}
					</button>
				</>
			}
		>
			<p className="text-muted-foreground">
				{t("Overwriting loses the other change. Reloading loses yours.")}
			</p>
		</Dialog>
	);
}
