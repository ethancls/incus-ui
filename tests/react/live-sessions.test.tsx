// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@xterm/addon-fit", () => ({
	FitAddon: class {
		fit() {}
	},
}));
vi.mock("@xterm/xterm", () => ({
	Terminal: class {
		cols = 80;
		rows = 24;
		options = {};
		modes = { applicationCursorKeysMode: false };
		element?: HTMLElement;
		written: string[] = [];
		type?: (input: string) => void;
		loadAddon() {}
		open(parent: HTMLElement) {
			this.element = document.createElement("div");
			this.element.dataset.testid = "terminal";
			parent.append(this.element);
		}
		onResize() {}
		onData(listener: (input: string) => void) {
			this.type = listener;
		}
		input(text: string) {
			this.type?.(text);
		}
		write(text: Uint8Array | string, done?: () => void) {
			this.element?.append(
				typeof text === "string" ? text : new TextDecoder().decode(text),
			);
			done?.();
		}
		reset() {
			this.element?.replaceChildren();
		}
		focus() {}
		dispose() {}
	},
}));

import { endSession, forgetEnded } from "../../src/instance/live-sessions.ts";
import { Session } from "../../src/instance/session.tsx";
import { shell } from "../../src/instance/shell.ts";
import { TerminalView } from "../../src/instance/terminal.tsx";

const web = { project: "default", name: "web" };
const sockets: Socket[] = [];
let posts: { url: string; body: Record<string, unknown> }[] = [];
let offline = false;
let log = "";

class Socket {
	static OPEN = 1;
	readyState = 1;
	sent: unknown[] = [];
	onopen?: () => void;
	onclose?: () => void;
	onmessage?: (event: { data: ArrayBuffer | string }) => void;
	url: URL;
	constructor(url: URL) {
		this.url = url;
		sockets.push(this);
	}
	send(data: unknown) {
		this.sent.push(data);
	}
	close() {
		if (this.readyState === 3) return;
		this.readyState = 3;
		this.onclose?.();
	}
}

const settle = () =>
	act(async () => void (await new Promise((r) => setTimeout(r))));
const connect = async () => {
	await settle();
	act(() => {
		for (const socket of sockets) socket.onopen?.();
	});
};

beforeEach(() => {
	sockets.length = 0;
	posts = [];
	offline = false;
	log = "";
	vi.stubGlobal("WebSocket", Socket);
	vi.stubGlobal("matchMedia", () => ({
		matches: true,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
	}));
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			disconnect() {}
		},
	);
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit = {}) => {
			if (offline) throw new TypeError("Failed to fetch");
			if (init.method === "DELETE") log = "";
			else if (url.includes("/console?") && !init.method)
				return new Response(log);
			if (init.method === "POST") {
				posts.push({ url, body: JSON.parse(String(init.body)) });
				return Response.json({
					type: "async",
					operation: "/1.0/operations/abc",
					metadata: { metadata: { fds: { "0": "data", control: "control" } } },
				});
			}
			return Response.json({
				type: "sync",
				metadata: { status_code: 200, metadata: { return: 0 } },
			});
		}),
	);
});

afterEach(() => {
	cleanup();
	for (const kind of ["exec", "console"] as const) {
		endSession(kind, web);
		forgetEnded(kind, web);
	}
});

test("a session is found again with its screen after leaving the page", async () => {
	const first = render(<Session kind="exec" instance={web} />);
	expect(screen.getByText("Connecting")).toBeTruthy();
	await connect();
	expect(screen.queryByText("Connecting")).toBeNull();
	const data = sockets.find(({ url }) => url.search.includes("secret=data"));
	act(() =>
		data?.onmessage?.({ data: new TextEncoder().encode("before").buffer }),
	);
	const terminal = screen.getByTestId("terminal");
	first.unmount();
	expect(screen.queryByTestId("terminal")).toBeNull();
	data?.onmessage?.({ data: new TextEncoder().encode(" away").buffer });

	render(<Session kind="exec" instance={web} />);
	await settle();
	expect(screen.getByTestId("terminal")).toBe(terminal);
	expect(terminal.textContent).toBe("before away");
	expect(posts).toHaveLength(1);
	expect(data?.readyState).toBe(1);
});

test("a shell and a console of one instance are two sessions", async () => {
	render(<Session kind="exec" instance={web} />);
	render(<Session kind="console" instance={web} />);
	await connect();
	expect(posts.map(({ url }) => url.split("?")[0])).toEqual([
		"/1.0/instances/web/exec",
		"/1.0/instances/web/console",
	]);
});

test("a shell that exits offers to reopen it, and the next visit opens a new one", async () => {
	const page = <Session kind="exec" instance={web} />;
	const first = render(page);
	await connect();
	expect(screen.queryByRole("button", { name: "Reopen" })).toBeNull();
	sockets[0].close();
	await settle();
	expect(screen.getByText("Session ended")).toBeTruthy();
	expect(screen.getByRole("button", { name: "Reopen" })).toBeTruthy();
	expect(sockets.every(({ readyState }) => readyState === 3)).toBe(true);
	first.unmount();
	render(page);
	await connect();
	expect(posts).toHaveLength(2);
	expect(screen.queryByText("Session ended")).toBeNull();
});

test("a session lost while away says so on return", async () => {
	const first = render(<Session kind="exec" instance={web} />);
	await connect();
	first.unmount();
	offline = true;
	sockets[0].close();
	await settle();
	offline = false;
	render(<Session kind="exec" instance={web} />);
	expect(screen.getByText("Connection lost")).toBeTruthy();
	expect(posts).toHaveLength(1);
	fireEvent.click(screen.getByRole("button", { name: "Reopen" }));
	await connect();
	expect(posts).toHaveLength(2);
	expect(screen.queryByText("Connection lost")).toBeNull();
});

test("the touch keys reach a session found again", async () => {
	render(<Session kind="exec" instance={web} />).unmount();
	render(<Session kind="exec" instance={web} />);
	await connect();
	const data = sockets.find(({ url }) => url.search.includes("secret=data"));
	const press = (name: string) =>
		fireEvent.click(screen.getByRole("button", { name }));
	press("Esc");
	press("Tab");
	press("Up arrow");
	press("Ctrl");
	press("Left arrow");
	press("Ctrl+C");
	expect(
		data?.sent.map((bytes) => new TextDecoder().decode(bytes as Uint8Array)),
	).toEqual(["\x1b", "\t", "\x1b[A", "\x1b[1;5D", "\x03"]);
});

test("the console of a stopped instance shows its log, then connects once it is up", async () => {
	log = "booted before";
	const target = { ...web, type: "container", status: "Stopped" };
	const { rerender } = render(
		<TerminalView kind="console" instance={target} />,
	);
	await settle();
	expect(screen.getByTestId("terminal").textContent).toBe("booted before");
	expect(screen.getByRole("button", { name: "Start" })).toBeTruthy();
	expect(screen.getByRole("button", { name: "Clear" })).toBeTruthy();
	expect(screen.queryByRole("button", { name: "Reopen" })).toBeNull();
	expect(posts).toHaveLength(0);

	rerender(
		<TerminalView kind="console" instance={{ ...target, status: "Running" }} />,
	);
	await connect();
	expect(posts).toHaveLength(1);
	expect(screen.getByTestId("terminal").textContent).toBe("booted before");
	expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
	expect(screen.queryByRole("button", { name: "Reopen" })).toBeNull();
});

test("only the console log of a container can be cleared", async () => {
	log = "booted before";
	const target = { ...web, type: "container", status: "Stopped" };
	const first = render(<TerminalView kind="console" instance={target} />);
	await settle();
	fireEvent.click(screen.getByRole("button", { name: "Clear" }));
	const confirm = await screen.findByRole("dialog");
	fireEvent.click(within(confirm).getByRole("button", { name: "Clear" }));
	await settle();
	expect(screen.getByTestId("terminal").textContent).toBe("");
	first.unmount();

	log = "booted before";
	render(
		<TerminalView
			kind="console"
			instance={{ ...target, type: "virtual-machine" }}
		/>,
	);
	await settle();
	expect(screen.getByTestId("terminal").textContent).toBe("booted before");
	expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
});

test("the shell suits the guest", () => {
	const login = shell(web).command[2];
	expect(login).toContain("su -l");
	// su cannot keep PROMPT_COMMAND on NixOS: the prompt is set after the login profile.
	expect(login).toContain("exec su -l -c 'export PROMPT_COMMAND=");
	expect(login).toContain("exec bash -i");
	expect(
		shell({ ...web, expanded_config: { "volatile.container.oci": "true" } })
			.command[2],
	).not.toContain("su -l");
	expect(
		shell({ ...web, expanded_config: { "image.os": "Windows" } }).command,
	).toEqual(["cmd.exe"]);
});
