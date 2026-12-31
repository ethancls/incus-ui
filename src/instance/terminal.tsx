// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { statusLabel, useT } from "@/i18n";
import { TerminalIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import { useInstance } from "./context.ts";
import {
	forgetEnded,
	isLive,
	type SessionKind,
	useLiveSession,
} from "./live-sessions.ts";
import { Session } from "./session.tsx";
import type { ShellTarget } from "./shell.ts";
import { StartButton } from "./ui.tsx";

/** The two ways into an instance; the shell needs no name in the address. */
export const terminalViews = ["shell", "console"] as const;
export type TerminalViewName = (typeof terminalViews)[number];

export interface TerminalTarget extends ShellTarget {
	type: string;
	status: string;
	state?: { processes?: number } | null;
}

export function TerminalView({
	kind = "exec",
	instance,
	fill,
	onStart,
}: {
	kind?: SessionKind;
	instance: TerminalTarget;
	/** Fills a window of its own. */
	fill?: boolean;
	/** Starts the instance from the empty state, when the caller knows how. */
	onStart?(): void;
}) {
	const t = useT();
	const { project, name, status } = instance;
	const live = isLive(useLiveSession(kind, instance));
	const agentless =
		kind === "exec" &&
		instance.type === "virtual-machine" &&
		status === "Running" &&
		(instance.state?.processes ?? 0) < 0;
	const ready =
		live || kind === "console" || (status === "Running" && !agentless);
	const [open, setOpen] = useState(ready);
	// A shell that was open stays on screen when the instance stops, with its last output.
	if (!open && ready) setOpen(true);
	// The console of an instance that is up again connects by itself, after its log.
	const again = kind === "console" && status !== "Stopped";
	useEffect(() => {
		if (!open || again) forgetEnded(kind, { project, name });
	}, [open, again, kind, project, name]);
	if (open)
		return (
			<Session
				kind={kind}
				instance={instance}
				fill={fill}
				compact={!!onStart}
				onStart={onStart}
			/>
		);
	if (agentless)
		return (
			<Empty
				icon={TerminalIcon}
				action={
					<Link
						to="/instances/$project/$name/terminal"
						params={{ project, name }}
						search={{ view: "console" }}
						className="control"
					>
						{t("Console")}
					</Link>
				}
			>
				{t("The VM agent is not running, so a shell cannot be opened.")}
			</Empty>
		);
	return (
		<Empty
			icon={TerminalIcon}
			action={<StartButton instance={instance} onStart={onStart} />}
		>
			{status === "Stopped"
				? t("The instance is stopped")
				: t("The instance is {status}", {
						status: statusLabel(status).toLowerCase(),
					})}
		</Empty>
	);
}

export function InstanceTerminal({ view }: { view?: TerminalViewName }) {
	const { instance } = useInstance();
	const kind = view === "console" ? "console" : "exec";
	return (
		// The switch between the two takes a row of its own on a phone.
		<div className="max-sm:[--session-above:19.75rem]">
			<TerminalView key={kind} kind={kind} instance={instance} />
		</div>
	);
}
