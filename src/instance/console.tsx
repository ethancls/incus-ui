// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { Empty } from "@/monitoring/panels";
import { instancePath, message } from "./api.ts";
import { useInstance } from "./context.ts";
import { Session } from "./session.tsx";
import { Lines } from "./ui.tsx";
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
	throw new Error(error || `Incus answered ${response.status}.`);
}

function ConsoleLog() {
	const { instance } = useInstance();
	const path = instancePath(instance, "/console");
	const { data, error, refresh } = useLoad(path, (signal) =>
		readText(path, signal),
	);
	return (
		<div className="space-y-3">
			<div className="flex min-h-8 items-center justify-between gap-3 text-sm">
				<p className="min-w-0 break-words text-destructive">
					{error && message(error)}
				</p>
				<button type="button" className="control" onClick={refresh}>
					Reload
				</button>
			</div>
			{data === undefined && !error && <Lines />}
			{data === "" && <Empty>The console log is empty</Empty>}
			{data && <pre className="log">{data}</pre>}
		</div>
	);
}

export function InstanceConsole() {
	const { instance } = useInstance();
	const [view, setView] = useState<"live" | "log">("live");
	const [session, setSession] = useState({ turn: 0, force: false });
	const stopped = instance.status === "Stopped";
	return (
		<div className="space-y-3">
			<fieldset className="flex gap-1">
				<legend className="sr-only">Console view</legend>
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
						className="row h-8 px-3 text-sm text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
					>
						{label}
					</button>
				))}
			</fieldset>
			{view === "log" ? (
				<ConsoleLog />
			) : stopped ? (
				<Empty>The instance is stopped</Empty>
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
