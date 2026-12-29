// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ComponentType, useState } from "react";
import { useT } from "@/i18n";
import { ActionMenu, Dialog } from "@/layout/controls";
import { FreezeIcon, RestartIcon, StartIcon, StopIcon } from "@/layout/icons";
import { BusyLabel } from "@/layout/spinner";
import { type BulkAction, changeInstancesState } from "./api.ts";

const labels: Record<BulkAction, string> = {
	start: "Start",
	stop: "Stop",
	restart: "Restart",
	freeze: "Freeze",
	unfreeze: "Unfreeze",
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

export function ProjectActions({
	project,
	onDone,
}: {
	project: string;
	onDone(): void;
}) {
	const t = useT();
	const [confirm, setConfirm] = useState<BulkAction>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const close = () => {
		if (busy) return;
		setConfirm(undefined);
		setError(undefined);
	};
	const submit = async () => {
		if (!confirm) return;
		setBusy(true);
		setError(undefined);
		try {
			await changeInstancesState(project, confirm);
			setBusy(false);
			setConfirm(undefined);
			onDone();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : String(cause));
			setBusy(false);
		}
	};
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
					label: t("{value} all", {
						value: t(labels[action]).toLowerCase(),
					}),
					icon,
					onSelect: () => {
						setError(undefined);
						setConfirm(action);
					},
				}))}
			/>
			{confirm && (
				<Dialog
					title={t("{value} all instances in {project}?", {
						value: t(labels[confirm]).toLowerCase(),
						project: project,
					})}
					keepOnOutsidePress
					onClose={close}
					footer={
						<>
							<button
								type="button"
								className="control"
								disabled={busy}
								onClick={close}
							>
								{t("Cancel")}
							</button>
							<button
								type="button"
								className={`control disabled:opacity-50 ${confirm === "stop" ? "text-destructive!" : "primary"}`}
								disabled={busy}
								aria-busy={busy}
								onClick={() => void submit()}
							>
								<BusyLabel busy={busy}>{labels[confirm]}</BusyLabel>
							</button>
						</>
					}
				>
					<p className="text-muted-foreground">
						{t(
							"Incus applies this to every eligible instance in the project, not only the selected rows.",
						)}
					</p>
					{error && (
						<p role="alert" className="mt-2 break-words text-destructive">
							{error}
						</p>
					)}
				</Dialog>
			)}
		</>
	);
}
