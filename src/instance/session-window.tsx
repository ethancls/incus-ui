// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useAnswer } from "@/auth/rights";
import { useT } from "@/i18n";
import { TerminalIcon } from "@/layout/icons";
import { Status } from "@/monitoring/panels";
import { readInstance } from "./api.ts";
import { TerminalView } from "./terminal.tsx";
import { Failure, Lines } from "./ui.tsx";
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
	const opens = useAnswer()(
		kind === "terminal" ? "instance.exec" : "instance.console",
		project,
		name,
	);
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
	return (
		<div className="flex h-svh flex-col bg-background text-foreground">
			<header
				data-keep-clear
				className="flex h-11 shrink-0 items-center gap-2 border-b px-3 text-sm"
			>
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
				{opens === false && (
					<Failure>{t("Your role does not open this page.")}</Failure>
				)}
				{data && opens && (
					<TerminalView
						kind={kind === "terminal" ? "exec" : "console"}
						instance={data}
					/>
				)}
			</div>
		</div>
	);
}
