// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { translate, useT } from "@/i18n";
import { ConfirmDialog } from "@/layout/controls";
import { DeleteIcon, LogsIcon, TerminalIcon } from "@/layout/icons";
import { Empty } from "@/monitoring/panels";
import { instancePath, message, run } from "./api.ts";
import { useInstance } from "./context.ts";
import { Session } from "./session.tsx";
import { Failure, Lines, StartButton } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

export async function readText(path: string, signal: AbortSignal) {
	const response = await fetch(path, {
		credentials: "include",
		cache: "no-store",
		signal,
	});
	const text = await response.text();
	if (response.ok) return text;
	let error: string | undefined;
	try {
		error = JSON.parse(text).error;
	} catch {
		// Not an Incus error document.
	}
	throw new Error(
		error || translate("Incus answered {status}.", { status: response.status }),
	);
}

function ConsoleLog() {
	const t = useT();
	const { instance } = useInstance();
	const path = instancePath(instance, "/console");
	const { data, error, refresh } = useLoad(path, (signal) =>
		readText(path, signal),
	);
	const [clearing, setClearing] = useState(false);
	return (
		<div className="space-y-3">
			{error && <Failure>{message(error)}</Failure>}
			{data === undefined && !error && <Lines />}
			{data === "" && (
				<Empty
					icon={LogsIcon}
					action={instance.status === "Stopped" && <StartButton />}
				>
					{t("The console log is empty")}
				</Empty>
			)}
			{data && (
				<>
					<div className="flex justify-end">
						<button
							type="button"
							className="control"
							onClick={() => setClearing(true)}
						>
							<DeleteIcon className="size-4 text-primary" />
							{t("Clear")}
						</button>
					</div>
					<pre className="log">{data}</pre>
				</>
			)}
			{clearing && (
				<ConfirmDialog
					title={t("Clear the console log?")}
					submit={t("Clear")}
					onClose={() => setClearing(false)}
					onConfirm={async () => {
						await run(instancePath(instance, "/console"), { method: "DELETE" });
						refresh();
					}}
				>
					<p className="text-muted-foreground">
						{t("The buffered console output is erased.")}
					</p>
				</ConfirmDialog>
			)}
		</div>
	);
}

export function InstanceConsole() {
	const t = useT();
	const { instance } = useInstance();
	const [view, setView] = useState<"live" | "log">("live");
	const [session, setSession] = useState({ turn: 0, force: false });
	const stopped = instance.status === "Stopped";
	return (
		<div
			className="space-y-3"
			style={{ "--session-above": "22.5rem" } as React.CSSProperties}
		>
			<fieldset className="flex gap-1">
				<legend className="sr-only">{t("Console view")}</legend>
				{(
					[
						["live", "Text console"],
						["log", "Log"],
					] as const
				).map(([key, label]) => (
					<button
						key={key}
						type="button"
						aria-pressed={view === key}
						onClick={() => setView(key)}
						className="row h-9 px-3 text-sm text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
					>
						{t(label)}
					</button>
				))}
			</fieldset>
			{view === "log" ? (
				<ConsoleLog />
			) : stopped ? (
				<Empty icon={TerminalIcon} action={<StartButton />}>
					{t("The instance is stopped")}
				</Empty>
			) : (
				<Session
					key={session.turn}
					kind="console"
					instance={instance}
					force={session.force}
					onReconnect={() =>
						setSession({ turn: session.turn + 1, force: false })
					}
					onTakeOver={() => setSession({ turn: session.turn + 1, force: true })}
				/>
			)}
		</div>
	);
}
