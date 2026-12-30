// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { statusLabel, useT } from "@/i18n";
import { TerminalIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import { InstanceConsole } from "./console.tsx";
import { useInstance } from "./context.ts";
import { Session } from "./session.tsx";
import { StartButton } from "./ui.tsx";

/** The two ways into an instance; the shell needs no name in the address. */
export const terminalViews = ["shell", "console"] as const;
export type TerminalViewName = (typeof terminalViews)[number];

export interface TerminalTarget {
	project: string;
	name: string;
	type: string;
	status: string;
	state?: { processes?: number } | null;
}

export function TerminalView({
	instance,
	onStart,
}: {
	instance: TerminalTarget;
	/** Starts the instance from the empty state, when the caller knows how. */
	onStart?(): void;
}) {
	const t = useT();
	const [turn, setTurn] = useState(0);
	const [open, setOpen] = useState(instance.status === "Running");
	// A session that was open stays on screen when the instance stops, with its last output.
	if (!open && instance.status === "Running") setOpen(true);
	if (!open)
		return (
			<Empty
				icon={TerminalIcon}
				action={<StartButton instance={instance} onStart={onStart} />}
			>
				{t("The instance is {status}", {
					status: statusLabel(instance.status).toLowerCase(),
				})}
			</Empty>
		);
	const agentless =
		instance.type === "virtual-machine" &&
		instance.status === "Running" &&
		(instance.state?.processes ?? 0) < 0;
	return (
		<>
			{agentless && (
				<output className="mb-3 text-sm text-muted-foreground">
					{t("The VM agent is not running, so a shell cannot be opened.")}
				</output>
			)}
			<Session
				key={turn}
				kind="exec"
				instance={instance}
				compact={!!onStart}
				onReconnect={() => setTurn(turn + 1)}
			/>
		</>
	);
}

export function InstanceTerminal({ view }: { view?: TerminalViewName }) {
	const { instance } = useInstance();
	return (
		// The switch between the two takes a row of its own on a phone.
		<div className="max-sm:[--session-above:22.5rem]">
			{view === "console" ? (
				<InstanceConsole />
			) : (
				<TerminalView instance={instance} />
			)}
		</div>
	);
}
