// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { TerminalIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import { useInstance } from "./context.ts";
import { Session } from "./session.tsx";
import { StartButton } from "./ui.tsx";

export function InstanceConsole() {
	const t = useT();
	const { instance } = useInstance();
	const [session, setSession] = useState({ turn: 0, force: false });
	if (instance.status === "Stopped")
		return (
			<Empty icon={TerminalIcon} action={<StartButton />}>
				{t("The instance is stopped")}
			</Empty>
		);
	return (
		<Session
			key={session.turn}
			kind="console"
			instance={instance}
			force={session.force}
			onReconnect={() => setSession({ turn: session.turn + 1, force: false })}
			onTakeOver={() => setSession({ turn: session.turn + 1, force: true })}
		/>
	);
}
