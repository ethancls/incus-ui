// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ActionMenu } from "@/layout/controls";
import {
	LogsIcon,
	RestartIcon,
	SnapshotsIcon,
	StartIcon,
	StopIcon,
	TerminalIcon,
} from "@/layout/icons";
import {
	changeInstanceState,
	type Instance,
	type InstanceAction,
} from "./api.ts";
import { instanceKey, isRunning } from "./monitor.ts";

export const progress: Record<InstanceAction, string> = {
	start: "Starting",
	stop: "Stopping",
	restart: "Restarting",
};

/** Starts, stops and restarts instances, and remembers what is under way. */
export function useInstanceActions(refresh: () => void) {
	const [pending, setPending] = useState<
		Record<string, InstanceAction | undefined>
	>({});
	const [failures, setFailures] = useState<string[]>([]);
	const act = async (instance: Instance, action: InstanceAction) => {
		const key = instanceKey(instance);
		setFailures([]);
		setPending((current) => ({ ...current, [key]: action }));
		try {
			await changeInstanceState(instance, action);
		} catch (cause) {
			setFailures((current) => [
				...current,
				`${instance.name}: ${cause instanceof Error ? cause.message : String(cause)}`,
			]);
		}
		setPending(({ [key]: _, ...rest }) => rest);
		refresh();
	};
	return { pending, failures, act };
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
	const { project, name } = instance;
	const params = { project, name };
	const running = isRunning(instance);
	return (
		<ActionMenu
			label={`Actions for ${name}`}
			entries={[
				...(running
					? [
							{
								label: "Terminal",
								icon: TerminalIcon,
								link: (
									<Link
										to="/instances/$project/$name/terminal"
										params={params}
									/>
								),
							},
						]
					: []),
				{
					label: "Logs",
					icon: LogsIcon,
					link: <Link to="/instances/$project/$name/logs" params={params} />,
				},
				{
					label: "Snapshots",
					icon: SnapshotsIcon,
					link: (
						<Link to="/instances/$project/$name/snapshots" params={params} />
					),
				},
				...(running
					? [
							{
								label: "Restart",
								icon: RestartIcon,
								separated: true,
								disabled: !!pending,
								onSelect: () => onAction("restart"),
							},
							{
								label: "Stop",
								icon: StopIcon,
								disabled: !!pending,
								onSelect: () => onAction("stop"),
							},
						]
					: [
							{
								label: "Start",
								icon: StartIcon,
								separated: true,
								disabled: !!pending,
								onSelect: () => onAction("start"),
							},
						]),
			]}
		/>
	);
}
