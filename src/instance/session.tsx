// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import "@xterm/xterm/css/xterm.css";
import { useEffect, useRef, useState } from "react";
import { statusLabel, useT } from "@/i18n";
import { ConfirmDialog } from "@/layout/controls";
import { DeleteIcon } from "@/layout/icons";
import { useTheme } from "@/layout/theme";
import { Status } from "@/monitoring/panels";
import { instancePath, run } from "./api.ts";
import {
	forgetEnded,
	openSession,
	type SessionKind,
	useLiveSession,
} from "./live-sessions.ts";
import type { ShellTarget } from "./shell.ts";
import { TerminalKeys, useTerminalKeys } from "./terminal-keys.tsx";
import { StartButton } from "./ui.tsx";

/** Shows the session of an instance, and opens it when there is none. */
export function Session({
	instance,
	kind,
	compact = false,
	fill = false,
	onStart,
}: {
	instance: ShellTarget;
	kind: SessionKind;
	/** Fits a bottom drawer rather than a page. */
	compact?: boolean;
	/** Fills the height of a window instead of a fixed share of the page. */
	fill?: boolean;
	/** Starts the instance, when the caller knows how. */
	onStart?(): void;
}) {
	const t = useT();
	// On a phone and in a window of its own, nothing else follows the theme.
	useTheme();
	const place = useRef<HTMLDivElement>(null);
	const session = useLiveSession(kind, instance);
	const { apply, ...keys } = useTerminalKeys(session?.terminal);
	const [clearing, setClearing] = useState(false);
	const phase = session?.phase ?? { state: "connecting" };
	const attach = session?.attach;

	useEffect(() => {
		if (!attach) openSession(kind, instance);
	}, [attach, kind, instance]);
	useEffect(() => {
		if (attach && place.current) return attach(place.current, apply);
	}, [attach, apply]);

	const reopen = (force?: boolean) => {
		forgetEnded(kind, instance);
		openSession(kind, instance, force);
	};
	const { status } = instance;
	const stopped = status === "Stopped";
	return (
		<div className={fill ? "flex h-full min-h-0 flex-col gap-3" : "space-y-3"}>
			<div
				className={`${fill ? "min-h-0 flex-1" : compact ? "h-[min(23rem,50svh)]" : "h-[calc(100svh-var(--session-above,16.25rem))] min-h-80 pointer-coarse:h-[calc(100svh-var(--session-above,16.25rem)-3.5rem-env(safe-area-inset-bottom,0px))]"} flex flex-col overflow-hidden rounded-xl bg-(--terminal)`}
			>
				<div className="flex min-h-11 shrink-0 flex-wrap items-center justify-end gap-2 border-b py-1 pr-1 pl-3 text-sm">
					<output
						className={`mr-auto min-w-0 break-words ${phase.state === "closed" && phase.error ? "text-destructive" : "text-muted-foreground"}`}
					>
						{phase.state === "connecting" && (
							<Status status="" busy>
								{t("Connecting")}
							</Status>
						)}
						{phase.state === "closed" &&
							(stopped && !phase.error
								? t("The instance is {status}", {
										status: statusLabel(status).toLowerCase(),
									})
								: phase.detail)}
					</output>
					{phase.state === "closed" ? (
						<>
							{/* Incus only clears the console log of a container. */}
							{kind === "console" &&
								instance.type === "container" &&
								!phase.blank && (
									<button
										type="button"
										className="control text-destructive!"
										onClick={() => setClearing(true)}
									>
										<DeleteIcon className="size-4" />
										{t("Clear")}
									</button>
								)}
							{stopped ? (
								<StartButton
									instance={{ ...instance, status }}
									onStart={onStart}
								/>
							) : (
								<>
									{kind === "console" && phase.error && (
										<button
											type="button"
											className="control"
											onClick={() => reopen(true)}
										>
											{t("Take over")}
										</button>
									)}
									<button
										type="button"
										className="primary"
										onClick={() => reopen()}
									>
										{t("Reopen")}
									</button>
								</>
							)}
						</>
					) : (
						<button
							type="button"
							className="control"
							onClick={() => session?.end()}
						>
							{t("End session")}
						</button>
					)}
				</div>
				<div className="min-h-0 flex-1 p-2">
					<div ref={place} className="relative size-full" />
				</div>
			</div>
			{phase.state === "connected" && <TerminalKeys {...keys} />}
			{clearing && (
				<ConfirmDialog
					title={t("Clear the console log?")}
					submit={t("Clear")}
					onClose={() => setClearing(false)}
					onConfirm={async () => {
						await run(instancePath(instance, "/console"), { method: "DELETE" });
						session?.wipe();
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
