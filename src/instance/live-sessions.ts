// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { FitAddon } from "@xterm/addon-fit";
import { type ITheme, Terminal } from "@xterm/xterm";
import { useSyncExternalStore } from "react";
import { translate } from "@/i18n";
import { request, Unreachable } from "@/monitoring/api";
import {
	type InstanceId,
	instancePath,
	json,
	message,
	type Operation,
	readText,
} from "./api.ts";
import { type ShellTarget, shell } from "./shell.ts";

export type SessionKind = "exec" | "console";

type Phase =
	| { state: "connecting" }
	| { state: "connected" }
	| {
			state: "closed";
			detail: string;
			error?: boolean;
			/** Whether nothing was ever shown. */
			blank: boolean;
	  };

/** A terminal and its connection, which outlive the page that shows them. */
interface LiveSession {
	phase: Phase;
	terminal: Terminal;
	/** Shows the terminal in a place, and gives back what takes it away again. */
	attach(place: HTMLElement, filter: (input: string) => string): () => void;
	end(): void;
	/** Empties the screen of a session that is over. */
	wipe(): void;
}

const lightPalette = {
	black: "#24292f",
	red: "#cf222e",
	green: "#116329",
	yellow: "#9a6700",
	blue: "#0969da",
	magenta: "#8250df",
	cyan: "#1b7c83",
	white: "#6e7781",
	brightBlack: "#57606a",
	brightRed: "#a40e26",
	brightGreen: "#1a7f37",
	brightYellow: "#7d4e00",
	brightBlue: "#0550ae",
	brightMagenta: "#6639ba",
	brightCyan: "#0a6c74",
	brightWhite: "#8c959f",
};

const darkPalette = {
	black: "#484f58",
	red: "#ff7b72",
	green: "#3fb950",
	yellow: "#d29922",
	blue: "#58a6ff",
	magenta: "#bc8cff",
	cyan: "#39c5cf",
	white: "#b1bac4",
	brightBlack: "#6e7681",
	brightRed: "#ffa198",
	brightGreen: "#56d364",
	brightYellow: "#e3b341",
	brightBlue: "#79c0ff",
	brightMagenta: "#d2a8ff",
	brightCyan: "#56d4dd",
	brightWhite: "#ffffff",
};

function theme(): ITheme {
	const style = getComputedStyle(document.documentElement);
	const value = (name: string) => style.getPropertyValue(name).trim();
	return {
		background: value("--background"),
		foreground: value("--foreground"),
		cursor: value("--primary"),
		cursorAccent: value("--background"),
		selectionBackground: value("--track"),
		...(document.documentElement.classList.contains("dark")
			? darkPalette
			: lightPalette),
	};
}

/** The end of a log is what matters, and a huge one would freeze the page. */
const LOG_SHOWN = 500_000;

/** One session of each kind for an instance, until the browser tab closes. */
const sessions = new Map<string, LiveSession>();
const listeners = new Set<() => void>();

const keyOf = (kind: SessionKind, { project, name }: InstanceId) =>
	`${kind}:${project}/${name}`;

function put(key: string, session: LiveSession | undefined) {
	if (session) sessions.set(key, session);
	else sessions.delete(key);
	for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

export function useLiveSession(kind: SessionKind, instance: InstanceId) {
	const key = keyOf(kind, instance);
	return useSyncExternalStore(subscribe, () => sessions.get(key));
}

export const isLive = (session: LiveSession | undefined) =>
	!!session && session.phase.state !== "closed";

export const endSession = (kind: SessionKind, instance: InstanceId) =>
	sessions.get(keyOf(kind, instance))?.end();

/** Forgets a session that is over, so the next visit opens a new one. */
export function forgetEnded(kind: SessionKind, instance: InstanceId) {
	const key = keyOf(kind, instance);
	const session = sessions.get(key);
	if (!session || isLive(session)) return;
	session.terminal.dispose();
	put(key, undefined);
}

/**
 * Opens a session unless one is there already; it connects once it is shown.
 * A console starts with what the instance wrote before, and stops there when it is not up.
 */
export function openSession(
	kind: SessionKind,
	instance: ShellTarget,
	force = false,
) {
	const key = keyOf(kind, instance);
	if (sessions.has(key)) return;
	const { project } = instance;
	const terminal = new Terminal({
		cursorBlink: true,
		fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
		fontSize: matchMedia("(pointer: coarse)").matches ? 14 : 13,
		minimumContrastRatio: 4.5,
		scrollback: kind === "console" ? 10_000 : 1000,
		theme: theme(),
	});
	const fit = new FitAddon();
	terminal.loadAddon(fit);
	const element = document.createElement("div");
	element.className = "absolute inset-0";

	let data: WebSocket | undefined;
	let control: WebSocket | undefined;
	let filter = (input: string) => input;
	let ended = false;
	let blank = true;

	const repaint = new MutationObserver(() => {
		terminal.options.theme = theme();
	});
	repaint.observe(document.documentElement, { attributeFilter: ["class"] });

	const show = (phase: Phase) => {
		const session = sessions.get(key);
		if (session) put(key, { ...session, phase });
	};
	const send = (command: object) => {
		if (control?.readyState === WebSocket.OPEN)
			control.send(JSON.stringify(command));
	};
	const resize = () =>
		send({
			command: "window-resize",
			args: { width: String(terminal.cols), height: String(terminal.rows) },
		});
	terminal.onResize(resize);
	const encoder = new TextEncoder();
	// Text frames mean end of stream to Incus, so input is always binary.
	terminal.onData((input) => {
		if (data?.readyState === WebSocket.OPEN)
			data.send(encoder.encode(filter(input)));
	});

	const close = (detail: string, error?: boolean) => {
		if (ended) return;
		ended = true;
		repaint.disconnect();
		terminal.options.disableStdin = true;
		terminal.options.cursorBlink = false;
		data?.close();
		control?.close();
		show({ state: "closed", detail, error, blank });
	};

	const connect = async () => {
		try {
			const { cols, rows } = terminal;
			const response = await request<{
				metadata: { fds: Record<string, string> };
			}>(
				instancePath(instance, `/${kind}`),
				json(
					"POST",
					kind === "console"
						? {
								type: "console",
								width: cols,
								height: rows,
								...(force && { force }),
							}
						: {
								...shell(instance),
								interactive: true,
								"wait-for-websocket": true,
								width: cols,
								height: rows,
							},
				),
			);
			const operation = response.operation?.split("?")[0];
			if (!operation)
				throw new Error(translate("Incus did not start a session."));
			if (ended) {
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
				if (ended || finishing) return;
				finishing = true;
				// The operation only completes once our sockets are gone.
				data?.close();
				control?.close();
				let detail = translate("Session ended");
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
						detail = translate("Session ended with exit code {code}", {
							code,
						});
				} catch (cause) {
					// Otherwise the operation is gone, once Incus has reported it.
					if (cause instanceof Unreachable) {
						detail = translate("Connection lost");
						failed = true;
					}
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
				if (ended) return;
				show({ state: "connected" });
				if (element.isConnected) terminal.focus();
			};
			data.onmessage = ({ data: chunk }) => {
				if (typeof chunk === "string") void finish();
				else {
					blank = false;
					terminal.write(new Uint8Array(chunk));
				}
			};
			data.onclose = () => void finish();
		} catch (cause) {
			close(message(cause), true);
		}
	};

	const begin = async () => {
		if (kind === "console") {
			const log = await readText(
				instancePath(instance, "/console"),
				AbortSignal.timeout(5000),
			).catch(() => "");
			if (ended) return;
			if (log) {
				blank = false;
				// The guest's old questions to its terminal are answered before anyone listens.
				await new Promise<void>((done) =>
					terminal.write(log.slice(-LOG_SHOWN), done),
				);
				if (ended) return;
			}
			if (instance.status === "Stopped")
				return close(translate("Session ended"));
		}
		await connect();
	};

	put(key, {
		phase: { state: "connecting" },
		terminal,
		attach(place, given) {
			place.append(element);
			filter = given;
			if (terminal.element) {
				fit.fit();
				if (data?.readyState === WebSocket.OPEN) terminal.focus();
			} else {
				terminal.open(element);
				fit.fit();
				void begin();
			}
			const observer = new ResizeObserver(() => fit.fit());
			observer.observe(element);
			return () => {
				observer.disconnect();
				// Another place may have taken the terminal over by now.
				if (element.parentElement !== place) return;
				element.remove();
				filter = (input) => input;
				if (sessions.get(key)?.terminal === terminal)
					forgetEnded(kind, instance);
			};
		},
		end() {
			if (kind === "exec") send({ command: "signal", signal: 1 });
			close(translate("Session ended"));
		},
		wipe() {
			blank = true;
			terminal.reset();
			const phase = sessions.get(key)?.phase;
			if (phase?.state === "closed") show({ ...phase, blank });
		},
	});
}
