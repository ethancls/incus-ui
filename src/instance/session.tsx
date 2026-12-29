// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import "@xterm/xterm/css/xterm.css";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import { useEffect, useRef, useState } from "react";
import { request } from "@/monitoring/api";
import { Status } from "@/monitoring/panels";
import {
	type InstanceId,
	instancePath,
	json,
	message,
	type Operation,
} from "./api.ts";

export type SessionKind = "exec" | "console";

type Phase =
	| { state: "connecting" }
	| { state: "connected" }
	| { state: "closed"; detail: string; error?: boolean };

const SHELL = "command -v bash >/dev/null && exec bash -l; exec sh -l";

function theme() {
	const style = getComputedStyle(document.documentElement);
	const value = (name: string) => style.getPropertyValue(name).trim();
	return {
		background: value("--background"),
		foreground: value("--foreground"),
		cursor: value("--primary"),
		cursorAccent: value("--background"),
		selectionBackground: value("--track"),
	};
}

function body(kind: SessionKind, { cols, rows }: Terminal) {
	return kind === "console"
		? { type: "console", width: cols, height: rows }
		: {
				command: ["sh", "-c", SHELL],
				environment: { TERM: "xterm-256color" },
				interactive: true,
				"wait-for-websocket": true,
				width: cols,
				height: rows,
			};
}

/** One terminal bound to one Incus exec or console operation. */
export function Session({
	instance,
	kind,
	force = false,
	compact = false,
	onReconnect,
	onTakeOver,
}: {
	instance: InstanceId;
	kind: SessionKind;
	force?: boolean;
	/** Fits a bottom drawer rather than a page. */
	compact?: boolean;
	onReconnect(): void;
	onTakeOver?(): void;
}) {
	const host = useRef<HTMLDivElement>(null);
	const [phase, setPhase] = useState<Phase>({ state: "connecting" });
	const { name, project } = instance;

	useEffect(() => {
		const element = host.current;
		if (!element) return;
		const terminal = new Terminal({
			cursorBlink: true,
			fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
			fontSize: 13,
			minimumContrastRatio: 4.5,
			theme: theme(),
		});
		const fit = new FitAddon();
		terminal.loadAddon(fit);
		terminal.open(element);
		fit.fit();
		const repaint = new MutationObserver(() => {
			terminal.options.theme = theme();
		});
		repaint.observe(document.documentElement, { attributeFilter: ["class"] });

		let data: WebSocket | undefined;
		let control: WebSocket | undefined;
		let disposed = false;
		let ended = false;
		const send = (command: object) => {
			if (control?.readyState === WebSocket.OPEN)
				control.send(JSON.stringify(command));
		};
		const resize = () =>
			send({
				command: "window-resize",
				args: { width: String(terminal.cols), height: String(terminal.rows) },
			});
		const observer = new ResizeObserver(() => fit.fit());
		observer.observe(element);
		terminal.onResize(resize);
		const encoder = new TextEncoder();
		// Text frames mean end of stream to Incus, so input is always binary.
		terminal.onData((input) => {
			if (data?.readyState === WebSocket.OPEN) data.send(encoder.encode(input));
		});

		const close = (detail: string, error?: boolean) => {
			if (disposed || ended) return;
			ended = true;
			terminal.options.disableStdin = true;
			terminal.options.cursorBlink = false;
			setPhase({ state: "closed", detail, error });
			data?.close();
			control?.close();
		};

		const connect = async () => {
			try {
				const response = await request<{
					metadata: { fds: Record<string, string> };
				}>(
					instancePath({ name, project }, `/${kind}`),
					json("POST", { ...body(kind, terminal), ...(force && { force }) }),
				);
				const operation = response.operation?.split("?")[0];
				if (!operation) throw new Error("Incus did not start a session.");
				if (disposed) {
					await request(`${operation}?project=${encodeURIComponent(project)}`, {
						method: "DELETE",
					}).catch(() => undefined);
					return;
				}
				const { fds } = response.metadata.metadata;
				const socket = (secret: string) => {
					const url = new URL(`${operation}/websocket`, location.href);
					url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
					url.searchParams.set("secret", secret);
					url.searchParams.set("project", project);
					return new WebSocket(url);
				};
				let finishing = false;
				const finish = async () => {
					if (disposed || ended || finishing) return;
					finishing = true;
					// The operation only completes once our sockets are gone.
					data?.close();
					control?.close();
					let detail = "Session ended";
					let failed = false;
					try {
						const { metadata } = await request<Operation>(
							`${operation}/wait?timeout=5&project=${encodeURIComponent(project)}`,
						);
						const code = metadata.metadata?.return;
						if (metadata.err) {
							detail = metadata.err;
							failed = true;
						} else if (typeof code === "number" && code !== 0)
							detail = `Session ended with exit code ${code}`;
					} catch {
						// The operation is gone once Incus has reported it.
					}
					close(detail, failed);
				};
				control = socket(fds.control);
				control.onopen = resize;
				// Incus closes the control socket first when the shell exits.
				control.onclose = () => void finish();
				data = socket(fds["0"]);
				data.binaryType = "arraybuffer";
				data.onopen = () => {
					setPhase({ state: "connected" });
					terminal.focus();
				};
				data.onmessage = ({ data: chunk }) => {
					if (typeof chunk === "string") void finish();
					else terminal.write(new Uint8Array(chunk));
				};
				data.onclose = () => void finish();
			} catch (cause) {
				close(message(cause), true);
			}
		};
		// Waiting a tick keeps a remount from opening a second session.
		const timer = setTimeout(() => void connect());

		return () => {
			disposed = true;
			clearTimeout(timer);
			if (kind === "exec" && !ended) send({ command: "signal", signal: 1 });
			data?.close();
			control?.close();
			observer.disconnect();
			repaint.disconnect();
			terminal.dispose();
		};
	}, [name, project, kind, force]);

	return (
		<div className="space-y-3">
			<div className="flex min-h-8 flex-wrap items-center justify-between gap-3 text-sm">
				<output
					className={`flex min-w-0 items-center gap-2 break-words ${phase.state === "closed" && phase.error ? "text-destructive" : "text-muted-foreground"}`}
				>
					{phase.state === "connecting" ? (
						<Status status="" busy>
							Connecting
						</Status>
					) : phase.state === "connected" ? (
						<Status status="Running">Connected</Status>
					) : (
						phase.detail
					)}
				</output>
				{phase.state === "closed" && (
					<div className="flex gap-2">
						{onTakeOver && phase.error && (
							<button type="button" className="control" onClick={onTakeOver}>
								Take over
							</button>
						)}
						<button type="button" className="control" onClick={onReconnect}>
							Reconnect
						</button>
					</div>
				)}
			</div>
			<div
				className={`${compact ? "h-[min(20rem,50svh)]" : "h-[calc(100svh-19rem)] min-h-80"} overflow-hidden rounded-xl border bg-background p-2`}
			>
				<div ref={host} className="size-full" />
			</div>
		</div>
	);
}
