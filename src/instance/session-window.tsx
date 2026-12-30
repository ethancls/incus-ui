// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { TerminalIcon } from "@/layout/icons";
import { Empty, Status } from "@/monitoring/panels";
import { readInstance } from "./api.ts";
import { Session } from "./session.tsx";
import { Failure, Lines, StartButton } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

/** A session on its own, without the application frame. */
export function SessionWindow({
	kind,
	project,
	name,
}: {
	kind: "terminal" | "console";
	project: string;
	name: string;
}) {
	const t = useT();
	const { data, error } = useLoad(
		`${project}/${name}`,
		(signal) => readInstance({ project, name }, signal),
		5000,
	);
	const [turn, setTurn] = useState(0);
	const [force, setForce] = useState(false);
	const close = () => {
		window.close();
		// A window opened by typing its address cannot close itself.
		setTimeout(() => {
			if (!window.closed)
				window.location.assign(
					`/ui/instances/${encodeURIComponent(project)}/${encodeURIComponent(name)}/terminal${kind === "console" ? "?view=console" : ""}`,
				);
		}, 200);
	};
	const agentless =
		data?.type === "virtual-machine" &&
		data.status === "Running" &&
		(data.state?.processes ?? 0) < 0;
	return (
		<div className="flex h-svh flex-col bg-background text-foreground">
			<header className="flex h-11 shrink-0 items-center gap-2 border-b px-3 text-sm">
				<TerminalIcon className="size-4 shrink-0 text-muted-foreground" />
				<span className="min-w-0 truncate font-medium">{name}</span>
				<span className="text-muted-foreground">
					{kind === "terminal" ? t("Terminal") : t("Console")}
				</span>
				<div className="ml-auto flex shrink-0 items-center gap-3">
					{data && <Status pill status={data.status} />}
					<button type="button" className="control" onClick={close}>
						{t("Close")}
					</button>
				</div>
			</header>
			<div className="flex min-h-0 flex-1 flex-col p-3">
				{error && !data && <Failure>{error}</Failure>}
				{!data && !error && <Lines />}
				{data && data.status === "Stopped" && (
					<Empty icon={TerminalIcon} action={<StartButton instance={data} />}>
						{t("The instance is stopped")}
					</Empty>
				)}
				{data && data.status !== "Stopped" && (
					<>
						{kind === "terminal" && agentless && (
							<output className="mb-3 text-sm text-muted-foreground">
								{t("The VM agent is not running, so a shell cannot be opened.")}
							</output>
						)}
						<Session
							key={turn}
							kind={kind === "terminal" ? "exec" : "console"}
							instance={{ project, name }}
							force={force}
							fill
							onReconnect={() => {
								setForce(false);
								setTurn(turn + 1);
							}}
							onTakeOver={
								kind === "console"
									? () => {
											setForce(true);
											setTurn(turn + 1);
										}
									: undefined
							}
						/>
					</>
				)}
			</div>
		</div>
	);
}
