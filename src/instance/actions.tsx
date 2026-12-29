// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { ActionMenu, Hint } from "@/layout/controls";
import {
	CopyIcon,
	DeleteIcon,
	ForceStopIcon,
	FreezeIcon,
	MoreIcon,
	MoveIcon,
	RebuildIcon,
	RenameIcon,
	RestartIcon,
	StartIcon,
	StopIcon,
} from "@/layout/icons";
import {
	changeState,
	type InstanceDetail,
	type InstanceId,
	message,
	type StateAction,
} from "./api.ts";
import { ManageDialog, type ManageKind } from "./manage.tsx";

const progress: Record<StateAction, string> = {
	start: "Starting",
	stop: "Stopping",
	restart: "Restarting",
	freeze: "Freezing",
	unfreeze: "Resuming",
};

export function Actions({
	instance,
	refresh,
	onFailure,
	onMoved,
	onDeleted,
}: {
	instance: InstanceDetail;
	refresh(): void;
	onFailure(message: string | undefined): void;
	onMoved(target: InstanceId): void;
	onDeleted(): void;
}) {
	const [pending, setPending] = useState<string>();
	const [dialog, setDialog] = useState<ManageKind>();
	const act = async (action: StateAction, force = false) => {
		onFailure(undefined);
		setPending(progress[action]);
		try {
			await changeState(instance, action, force);
		} catch (cause) {
			onFailure(message(cause));
		}
		setPending(undefined);
		refresh();
	};
	const running = instance.status === "Running";
	const frozen = instance.status === "Frozen";
	const stopped = instance.status === "Stopped";
	const buttons = [
		!running && !frozen && (["Start", StartIcon, () => act("start")] as const),
		frozen && (["Resume", StartIcon, () => act("unfreeze")] as const),
		running && (["Restart", RestartIcon, () => act("restart")] as const),
		running && (["Freeze", FreezeIcon, () => act("freeze")] as const),
		running && (["Stop", StopIcon, () => act("stop")] as const),
		!stopped &&
			(["Force stop", ForceStopIcon, () => act("stop", true)] as const),
	].filter((button) => !!button);
	const entries = [
		["rename", "Rename", RenameIcon],
		["copy", "Copy", CopyIcon],
		["move", "Move", MoveIcon],
		["rebuild", "Rebuild", RebuildIcon],
		["delete", "Delete", DeleteIcon],
	] as const;
	return (
		<div className="flex flex-wrap items-center gap-2">
			{pending && <output className="animate-pulse text-sm">{pending}</output>}
			{buttons.map(([label, Icon, press]) => (
				<Hint key={label} text={label}>
					<button
						type="button"
						className="control disabled:opacity-40"
						disabled={!!pending}
						aria-label={label}
						onClick={() => void press()}
					>
						<Icon className="size-4 text-primary" />
						<span className="max-sm:hidden">{label}</span>
					</button>
				</Hint>
			))}
			<ActionMenu
				label="More actions"
				trigger={
					<button type="button" className="control px-2!">
						<MoreIcon className="size-4" />
					</button>
				}
				entries={entries.map(([kind, label, icon]) => ({
					label,
					icon,
					danger: kind === "delete",
					separated: kind === "delete",
					onSelect: () => setDialog(kind),
				}))}
			/>
			{dialog && (
				<ManageDialog
					kind={dialog}
					instance={instance}
					onClose={() => setDialog(undefined)}
					onChanged={refresh}
					onMoved={onMoved}
					onDeleted={onDeleted}
				/>
			)}
		</div>
	);
}
