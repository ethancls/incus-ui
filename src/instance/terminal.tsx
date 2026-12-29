// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { TerminalIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import { useInstance } from "./context.ts";
import { Session } from "./session.tsx";
import { StartButton } from "./ui.tsx";

export function InstanceTerminal() {
	const { instance } = useInstance();
	const [turn, setTurn] = useState(0);
	const [open, setOpen] = useState(instance.status === "Running");
	// A session that was open stays on screen when the instance stops, with its last output.
	if (!open && instance.status === "Running") setOpen(true);
	if (!open)
		return (
			<Empty icon={TerminalIcon} action={<StartButton />}>
				The instance is {instance.status.toLowerCase()}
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
					The VM agent is not running, so a shell cannot be opened.
				</output>
			)}
			<Session
				key={turn}
				kind="exec"
				instance={instance}
				onReconnect={() => setTurn(turn + 1)}
			/>
		</>
	);
}
