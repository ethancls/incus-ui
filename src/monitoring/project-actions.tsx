// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ComponentType, useState } from "react";
import { useT } from "@/i18n";
import { ActionMenu, ConfirmDialog } from "@/layout/controls";
import { FreezeIcon, RestartIcon, StartIcon, StopIcon } from "@/layout/icons";
import { type BulkAction, changeInstancesState } from "./api.ts";

const labels: Record<BulkAction, string> = {
	start: "Start",
	stop: "Stop",
	restart: "Restart",
	freeze: "Freeze",
	unfreeze: "Resume",
};

const actions: {
	action: BulkAction;
	icon: ComponentType<{ className?: string }>;
}[] = [
	{ action: "start", icon: StartIcon },
	{ action: "restart", icon: RestartIcon },
	{ action: "stop", icon: StopIcon },
	{ action: "freeze", icon: FreezeIcon },
	{ action: "unfreeze", icon: StartIcon },
];

const capitalize = (text: string) =>
	text.charAt(0).toUpperCase() + text.slice(1);

export function ProjectActions({
	project,
	ephemeral,
	onDone,
}: {
	project: string;
	/** Whether a stop also deletes some of them. */
	ephemeral: boolean;
	onDone(): void;
}) {
	const t = useT();
	const [confirm, setConfirm] = useState<BulkAction>();
	const close = () => setConfirm(undefined);
	return (
		<>
			<ActionMenu
				label={t("Actions for all instances in {project}", {
					project: project,
				})}
				trigger={
					<button type="button" className="control">
						{t("All in project")}
					</button>
				}
				entries={actions.map(({ action, icon }) => ({
					label: capitalize(
						t("{value} all", { value: t(labels[action]).toLowerCase() }),
					),
					icon,
					onSelect: () => setConfirm(action),
				}))}
			/>
			{confirm && (
				<ConfirmDialog
					title={t("{value} all instances in {project}?", {
						value: t(labels[confirm]),
						project: project,
					})}
					submit={labels[confirm]}
					danger={confirm === "stop"}
					onClose={close}
					onConfirm={async () => {
						await changeInstancesState(project, confirm);
						onDone();
					}}
				>
					<p className="text-muted-foreground">
						{t(
							"Incus applies this to every eligible instance in the project, not only the selected rows.",
						)}
						{confirm === "stop" &&
							ephemeral &&
							` ${t("The ephemeral ones are deleted when they stop.")}`}
					</p>
				</ConfirmDialog>
			)}
		</>
	);
}
