// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { type Action, useCan } from "@/auth/rights";
import { useT } from "@/i18n";
import {
	ActionMenu,
	ConfirmDialog,
	Hint,
	type MenuEntry,
} from "@/layout/controls";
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
	TransmissionIcon,
} from "@/layout/icons";
import { notifyFailure } from "@/layout/toast";
import {
	changeState,
	type InstanceDetail,
	type InstanceId,
	isUp,
	message,
	type StateAction,
} from "./api.ts";
import { PortForwardDrawer } from "./connections.tsx";
import { ManageDialog, type ManageKind } from "./manage.tsx";
import { powerFailures } from "./power.ts";
import { StopEphemeral } from "./stop-ephemeral.tsx";

const progress: Record<StateAction, string> = {
	start: "Starting",
	stop: "Stopping",
	restart: "Restarting",
	freeze: "Freezing",
	unfreeze: "Resuming",
};

export function Actions({
	instance,
	pending,
	onPending: setPending,
	refresh,
	onFailure,
	onMoved,
	onDeleted,
}: {
	instance: InstanceDetail;
	pending?: string;
	onPending(progress: string | undefined): void;
	refresh(): void;
	/** What Incus answered, once a toast has said it. */
	onFailure(reason: string | undefined): void;
	onMoved(target: InstanceId): void;
	onDeleted(): void;
}) {
	const t = useT();
	const can = useCan();
	const may = (action: Action) => can(action, instance.project, instance.name);
	const powers = may("instance.state");
	const [dialog, setDialog] = useState<ManageKind>();
	const [forward, setForward] = useState(false);
	const [forcing, setForcing] = useState(false);
	const [stopping, setStopping] = useState(false);
	const act = async (action: StateAction, force = false) => {
		onFailure(undefined);
		setPending(progress[action]);
		try {
			await changeState(instance, action, force);
			if (action === "stop" && instance.ephemeral) return onDeleted();
		} catch (cause) {
			notifyFailure(
				t(powerFailures[action][0], { name: instance.name }),
				cause,
			);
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
		!stopped &&
			([
				"Stop",
				StopIcon,
				() => (instance.ephemeral ? setStopping(true) : act("stop")),
			] as const),
	].filter((button) => !!button && powers) as [
		string,
		typeof StartIcon,
		() => unknown,
	][];
	const power = [
		running && {
			label: "Freeze",
			icon: FreezeIcon,
			disabled: !!pending,
			onSelect: () => void act("freeze"),
		},
		!stopped && {
			label: t("Force stop"),
			icon: ForceStopIcon,
			disabled: !!pending,
			onSelect: () => setForcing(true),
		},
	].filter((entry) => !!entry && powers) as MenuEntry[];
	const manage = (
		[
			["rename", "Rename", RenameIcon],
			["copy", "Copy", CopyIcon],
			["move", "Move", MoveIcon],
			["rebuild", "Rebuild", RebuildIcon],
			["delete", "Delete", DeleteIcon],
		] as const
	)
		// A copy changes nothing here, and may go to another project.
		.filter(([kind]) =>
			kind === "copy" ? can("instance.create") : may("instance.edit"),
		)
		.map(([kind, label, icon]) => {
			const kept = kind !== "copy" && kind !== "move" && isUp(instance);
			return {
				label,
				icon,
				danger: !kept && (kind === "delete" || kind === "rebuild"),
				separated:
					kind === "delete" ||
					kind === "rebuild" ||
					(kind === "rename" && power.length > 0),
				disabled: kept,
				reason: kept ? t("Stop the instance first.") : undefined,
				onSelect: () => setDialog(kind),
			};
		});
	return (
		<div className="flex flex-wrap items-center gap-2">
			{buttons.map(([label, Icon, press]) => (
				<Hint key={label} text={t(label)}>
					<button
						type="button"
						className="control disabled:opacity-40"
						disabled={!!pending}
						aria-label={t(label)}
						onClick={() => void press()}
					>
						<Icon className="size-4 text-primary" />
						<span className="max-sm:hidden">{t(label)}</span>
					</button>
				</Hint>
			))}
			<ActionMenu
				label={t("More actions")}
				trigger={
					<button type="button" className="control px-2!">
						<MoreIcon className="size-4" />
					</button>
				}
				entries={[
					...power,
					...(may("instance.connect")
						? [
								{
									label: t("Tunnel to my computer"),
									icon: TransmissionIcon,
									disabled: instance.status !== "Running",
									onSelect: () => setForward(true),
								},
							]
						: []),
					...manage,
				]}
			/>
			{forward && (
				<PortForwardDrawer
					instance={instance}
					onClose={() => setForward(false)}
				/>
			)}
			{forcing && (
				<ConfirmDialog
					title={t("Force stop {name}?", { name: instance.name })}
					submit={t("Force stop")}
					onClose={() => setForcing(false)}
					onConfirm={async () => {
						setPending(progress.stop);
						try {
							await changeState(instance, "stop", true);
						} catch (cause) {
							setPending(undefined);
							refresh();
							throw cause;
						}
						if (instance.ephemeral) return onDeleted();
						setPending(undefined);
						refresh();
					}}
				>
					<p className="text-muted-foreground">
						{instance.ephemeral
							? t("It is ephemeral: Incus deletes it when it stops.")
							: t("The instance's unsaved state is lost.")}
					</p>
				</ConfirmDialog>
			)}
			{stopping && (
				<StopEphemeral
					instances={[instance]}
					onClose={() => setStopping(false)}
					onConfirm={() => void act("stop")}
				/>
			)}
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
