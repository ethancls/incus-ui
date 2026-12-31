// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import "@xterm/xterm/css/xterm.css";
import { useEffect, useRef } from "react";
import { useT } from "@/i18n";
import { Hint } from "@/layout/controls";
import { EndSessionIcon } from "@/layout/icons";
import { Status } from "@/monitoring/panels";
import type { InstanceId } from "./api.ts";
import {
	endSession,
	forgetEnded,
	isLive,
	openSession,
	type SessionKind,
	useLiveSession,
} from "./live-sessions.ts";
import type { ShellTarget } from "./shell.ts";
import { TerminalKeys, useTerminalKeys } from "./terminal-keys.tsx";

/** Shows the session of an instance, and opens it when there is none. */
export function Session({
	instance,
	kind,
	compact = false,
	fill = false,
}: {
	instance: ShellTarget;
	kind: SessionKind;
	/** Fits a bottom drawer rather than a page. */
	compact?: boolean;
	/** Fills the height of a window instead of a fixed share of the page. */
	fill?: boolean;
}) {
	const t = useT();
	const place = useRef<HTMLDivElement>(null);
	const session = useLiveSession(kind, instance);
	const { apply, ...keys } = useTerminalKeys(session?.terminal);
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
	const closed = phase.state === "closed";
	return (
		<div className={fill ? "flex h-full min-h-0 flex-col gap-3" : "space-y-3"}>
			<div
				className={`${fill ? "min-h-0 flex-1" : compact ? "h-[min(20rem,50svh)]" : "h-[calc(100svh-var(--session-above,16.25rem))] min-h-80 pointer-coarse:h-[calc(100svh-var(--session-above,16.25rem)-3.5rem-env(safe-area-inset-bottom,0px))]"} relative flex flex-col overflow-hidden rounded-xl border bg-background p-2`}
			>
				<div ref={place} className="relative min-h-0 flex-1" />
				<div
					className={
						closed
							? "mt-2 flex shrink-0 flex-wrap items-center justify-between gap-3 border-t px-2 pt-2 text-sm"
							: "pointer-events-none absolute inset-0 grid place-items-center text-sm"
					}
				>
					<output
						className={`min-w-0 break-words ${closed && phase.error ? "text-destructive" : "text-muted-foreground"}`}
					>
						{phase.state === "connecting" && (
							<Status status="" busy>
								{t("Connecting")}
							</Status>
						)}
						{closed && phase.detail}
					</output>
					{closed && (
						<div className="flex gap-2">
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
								{t("Reconnect")}
							</button>
						</div>
					)}
				</div>
			</div>
			{phase.state === "connected" && <TerminalKeys {...keys} />}
		</div>
	);
}

/** Ends the session of an instance, which otherwise stays open behind the other pages. */
export function EndSession({
	instance,
	kind,
}: {
	instance: InstanceId;
	kind: SessionKind;
}) {
	const t = useT();
	if (!isLive(useLiveSession(kind, instance))) return null;
	return (
		<Hint text="End session">
			<button
				type="button"
				className="control"
				aria-label={t("End session")}
				onClick={() => endSession(kind, instance)}
			>
				<EndSessionIcon className="size-4" />
			</button>
		</Hint>
	);
}
