// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { type Action, useCan } from "@/auth/rights";
import { translate, useT } from "@/i18n";
import {
	changeState,
	type InstanceDetail,
	isUp,
	readInstance,
} from "@/instance/api";
import { LogsView, type LogView } from "@/instance/logs";
import { ManageDialog, type ManageKind } from "@/instance/manage";
import { powerFailures } from "@/instance/power";
import { StopEphemeral } from "@/instance/stop-ephemeral";
import { TerminalView } from "@/instance/terminal";
import { ActionMenu, Drawer } from "@/layout/controls";
import {
	CopyIcon,
	DeleteIcon,
	LogsIcon,
	RestartIcon,
	SnapshotsIcon,
	StartIcon,
	StopIcon,
	TerminalIcon,
} from "@/layout/icons";
import { notifyFailure, notifyFailures } from "@/layout/toast";
import type { Instance, InstanceAction } from "./api.ts";
import { instanceKey, isFrozen, isRunning, useMonitor } from "./monitor.ts";

export const progress: Record<InstanceAction, string> = {
	start: "Starting",
	stop: "Stopping",
	restart: "Restarting",
	unfreeze: "Resuming",
};

const powerActions = {
	start: { action: "start", label: "Start", icon: StartIcon },
	unfreeze: { action: "unfreeze", label: "Resume", icon: StartIcon },
	restart: { action: "restart", label: "Restart", icon: RestartIcon },
	stop: { action: "stop", label: "Stop", icon: StopIcon },
} as const satisfies Record<InstanceAction, unknown>;

/** What can be done to the power of an instance in its present state. */
export const powerActionsFor = (instance: Instance) =>
	isRunning(instance)
		? [powerActions.restart, powerActions.stop]
		: isFrozen(instance)
			? [powerActions.unfreeze, powerActions.stop]
			: [powerActions.start];

/** Starts, stops, restarts and resumes instances, and remembers what is under way. */
export function useInstanceActions(refresh: () => void) {
	const [pending, setPending] = useState<
		Record<string, InstanceAction | undefined>
	>({});
	const [stopping, setStopping] = useState<Instance[]>();
	const send = async (targets: Instance[], action: InstanceAction) => {
		const failures: { name: string; cause: unknown }[] = [];
		await Promise.all(
			targets.map(async (instance) => {
				const key = instanceKey(instance);
				setPending((current) => ({ ...current, [key]: action }));
				try {
					await changeState(instance, action);
				} catch (cause) {
					failures.push({ name: instance.name, cause });
				}
				setPending(({ [key]: _, ...rest }) => rest);
			}),
		);
		notifyFailures(...powerFailures[action], failures);
		refresh();
	};
	const act = (targets: Instance[], action: InstanceAction) => {
		if (action === "stop" && targets.some(({ ephemeral }) => ephemeral))
			setStopping(targets);
		else void send(targets, action);
	};
	/** Must be rendered by the page: some stops ask first. */
	const confirmation = stopping && (
		<StopEphemeral
			instances={stopping}
			onClose={() => setStopping(undefined)}
			onConfirm={() => void send(stopping, "stop")}
		/>
	);
	return {
		pending,
		act,
		confirmation,
	};
}

export function QuickActions({
	instance,
	pending,
	onAction,
}: {
	instance: Instance;
	pending?: InstanceAction;
	onAction(action: InstanceAction): void;
}) {
	const t = useT();
	const { project, name } = instance;
	const params = { project, name };
	const running = isRunning(instance);
	const can = useCan();
	const may = (action: Action) => can(action, project, name);
	const [logView, setLogView] = useState<LogView>();
	const [open, setOpen] = useState<"terminal" | "logs">();
	const [dialog, setDialog] = useState<ManageKind>();
	const [detail, setDetail] = useState<InstanceDetail>();
	const { refresh } = useMonitor();
	const navigate = useNavigate();
	useEffect(() => {
		if (!dialog) return;
		let stale = false;
		setDetail(undefined);
		readInstance({ project, name }).then(
			(data) => !stale && setDetail(data),
			(cause) => {
				if (stale) return;
				setDialog(undefined);
				notifyFailure(translate("Could not read {name}", { name }), cause);
			},
		);
		return () => {
			stale = true;
		};
	}, [dialog, project, name]);
	const full =
		open === "terminal"
			? "/instances/$project/$name/terminal"
			: "/instances/$project/$name/logs";
	return (
		<>
			<ActionMenu
				label={t("Actions for {name}", { name: name })}
				entries={[
					...(running && may("instance.exec")
						? [
								{
									label: "Terminal",
									icon: TerminalIcon,
									onSelect: () => setOpen("terminal"),
								},
							]
						: []),
					{
						label: "Logs",
						icon: LogsIcon,
						onSelect: () => setOpen("logs"),
					},
					{
						label: "Backups",
						icon: SnapshotsIcon,
						link: (
							<Link to="/instances/$project/$name/backups" params={params} />
						),
					},
					...(can("instance.create")
						? [
								{
									label: "Copy",
									icon: CopyIcon,
									onSelect: () => setDialog("copy"),
								},
							]
						: []),
					...(may("instance.state") ? powerActionsFor(instance) : []).map(
						({ action, label, icon }, index) => ({
							label,
							icon,
							separated: index === 0,
							disabled: !!pending,
							onSelect: () => onAction(action),
						}),
					),
					...(may("instance.edit")
						? [
								{
									label: "Delete",
									icon: DeleteIcon,
									danger: !isUp(instance),
									separated: true,
									disabled: isUp(instance),
									reason: isUp(instance)
										? t("Stop the instance first.")
										: undefined,
									onSelect: () => setDialog("delete"),
								},
							]
						: []),
				]}
			/>
			{dialog && detail && (
				<ManageDialog
					kind={dialog}
					instance={detail}
					onClose={() => setDialog(undefined)}
					onChanged={refresh}
					onMoved={(target) => {
						setDialog(undefined);
						refresh();
						void navigate({
							to: "/instances/$project/$name",
							params: target,
						});
					}}
					onDeleted={() => {
						setDialog(undefined);
						refresh();
					}}
				/>
			)}
			<Drawer
				title={
					open === "terminal"
						? t("Terminal, {name}", { name: name })
						: t("Logs, {name}", { name: name })
				}
				open={!!open}
				side="bottom"
				fill={open === "terminal"}
				actions={
					open && (
						<Link
							to={full}
							params={params}
							search={open === "logs" ? { view: logView } : {}}
							className="control"
						>
							{t("Full page")}
						</Link>
					)
				}
				onClose={() => setOpen(undefined)}
			>
				{open === "terminal" && (
					<TerminalView
						instance={{
							...params,
							type: instance.type,
							status: instance.status,
							expanded_config: instance.expanded_config,
							state: instance.state as
								| { processes?: number }
								| null
								| undefined,
						}}
						onStart={() => onAction(isFrozen(instance) ? "unfreeze" : "start")}
					/>
				)}
				{open === "logs" && (
					<LogsView instance={params} view={logView} onView={setLogView} />
				)}
			</Drawer>
		</>
	);
}
