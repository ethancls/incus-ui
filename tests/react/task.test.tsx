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

vi.mock("../../shared/state/src/index.ts", () => ({
	useProjectScope: () => ({ scope: {}, setScope: vi.fn() }),
}));
vi.mock("@/router", () => ({ getRouter: vi.fn() }));

import { Form } from "../../src/create/form.tsx";
import { ManageDialog } from "../../src/instance/manage.tsx";
import { changePower } from "../../src/instance/power.ts";
import { handOver, track } from "../../src/layout/task.ts";
import { dismiss } from "../../src/layout/toast.ts";
import { Toaster } from "../../src/layout/toaster.tsx";
import { UploadArea } from "../../src/layout/upload-area.tsx";
import { Refused, send } from "../../src/monitoring/api.ts";
import { FakeUpload } from "./support/xhr.ts";

beforeEach(() => {
	vi.useFakeTimers();
	FakeUpload.sent = [];
	vi.stubGlobal("XMLHttpRequest", FakeUpload);
	vi.stubGlobal("matchMedia", (media: string) => ({
		matches: false,
		media,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
	}));
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	);
});

afterEach(() => {
	act(() => dismiss(undefined as never));
	cleanup();
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

const cards = () =>
	[...document.querySelectorAll<HTMLElement>(".toast")].filter(
		(card) => !card.hasAttribute("data-ending-style"),
	);
const only = () => {
	expect(cards()).toHaveLength(1);
	return cards()[0] as HTMLElement;
};
const title = (card: HTMLElement) =>
	card.querySelector(".toast-title")?.textContent;
const wait = (ms: number) =>
	act(async () => {
		await vi.advanceTimersByTimeAsync(ms);
	});
const press = (card: HTMLElement, name: string) =>
	act(async () => {
		fireEvent.click(within(card).getByRole("button", { name, hidden: true }));
		await vi.advanceTimersByTimeAsync(0);
	});
const closing = () => {
	const event = new Event("beforeunload", { cancelable: true });
	window.dispatchEvent(event);
	return event.defaultPrevented;
};
const words = {
	title: "Copying nixos",
	done: "nixos copied",
	failed: "Could not copy nixos",
};
const file = (name: string, size: number) =>
	new File([new Uint8Array(size)], name);

async function upload(...files: File[]) {
	const onDone = vi.fn();
	render(
		<Toaster>
			<UploadArea
				names={[]}
				send={(item, transfer) => send(`/${item.name}`, item, {}, transfer)}
				onDone={onDone}
			/>
		</Toaster>,
	);
	await act(async () => {
		fireEvent.change(screen.getByLabelText("Files to upload"), {
			target: { files },
		});
	});
	return onDone;
}
const last = () => FakeUpload.sent.at(-1) as FakeUpload;

test("a quick task that works says nothing, a slow one turns into its result", async () => {
	render(<Toaster />);
	void track(words, () => new Promise((done) => setTimeout(done, 300)));
	await wait(1000);
	expect(cards()).toHaveLength(0);
	void track(words, () => new Promise((done) => setTimeout(done, 900)));
	await wait(399);
	expect(cards()).toHaveLength(0);
	await wait(10);
	const card = only();
	expect(card.dataset.tone).toBe("loading");
	expect(title(card)).toBe("Copying nixos");
	expect(
		within(card)
			.getByRole("progressbar", { hidden: true })
			.hasAttribute("aria-valuenow"),
	).toBe(false);
	await wait(600);
	expect(only()).toBe(card);
	expect(card.dataset.tone).toBe("success");
	expect(title(card)).toBe("nixos copied");
	await wait(5500);
	expect(cards()).toHaveLength(0);
});

test("an upload shows what really left, then that the server works", async () => {
	const onDone = await upload(file("disk.img", 2048));
	await wait(450);
	act(() => last().progress(512, 2048));
	const card = only();
	expect(title(card)).toBe("Sending disk.img");
	expect(card.querySelector(".toast-percent")?.textContent).toBe("25%");
	expect(card.textContent).toContain("512 B of 2 KiB");
	expect(
		within(card)
			.getByRole("progressbar", { hidden: true })
			.getAttribute("aria-valuenow"),
	).toBe("25");
	expect(closing()).toBe(true);
	act(() => last().progress(2048, 2048));
	expect(card.textContent).toContain("The server is finishing");
	expect(card.querySelector(".toast-percent")).toBeNull();
	expect(within(card).queryByText("Cancel")).toBeNull();
	await act(async () => last().answer(200, { type: "sync" }));
	expect(only()).toBe(card);
	expect(title(card)).toBe("disk.img sent");
	expect(card.textContent).not.toContain("The server is finishing");
	expect(closing()).toBe(false);
	expect(onDone).toHaveBeenCalledTimes(1);
});

test("cancelling an upload stops the request and says so once", async () => {
	await upload(file("a.img", 100), file("b.img", 100));
	await wait(450);
	expect(only().textContent).toContain("1 of 2");
	await press(only(), "Cancel");
	expect(FakeUpload.sent).toHaveLength(1);
	expect(closing()).toBe(false);
	await wait(500);
	const card = only();
	expect(card.dataset.tone).toBe("info");
	expect(title(card)).toBe("Cancelled: Sending 2 files");
});

test("a batch goes on after a failure, names it, and sends only that one again", async () => {
	await upload(file("a", 10), file("b", 10), file("c", 10));
	await wait(450);
	await act(async () => last().answer(200, { type: "sync" }));
	expect(only().textContent).toContain("2 of 3");
	act(() => last().progress(5, 10));
	await act(async () => last().drop());
	expect(only().textContent).toContain("3 of 3");
	await act(async () => last().answer(200, { type: "sync" }));
	const card = only();
	expect(card.dataset.tone).toBe("error");
	expect(title(card)).toBe("Could not send b");
	expect(card.textContent).toContain("The upload was interrupted.");
	await press(card, "Try again");
	expect(FakeUpload.sent.map(({ url }) => url)).toEqual([
		"/a",
		"/b",
		"/c",
		"/b",
	]);
});

test("a refusal offers no second try", async () => {
	render(<Toaster />);
	void track({ ...words, retry: vi.fn() }, async () => {
		throw new Refused("Forbidden");
	}).catch(() => {});
	await wait(0);
	expect(only().dataset.tone).toBe("warning");
	expect(within(only()).queryByText("Try again")).toBeNull();
});

function form(submit: Parameters<typeof Form>[0]["submit"]) {
	const page = (shown: boolean) => (
		<Toaster>
			{shown && (
				<Form name="nixos" submit={submit}>
					<input aria-label="Name" />
				</Form>
			)}
		</Toaster>
	);
	const { rerender } = render(page(true));
	return {
		send: () =>
			act(async () => {
				fireEvent.click(screen.getByRole("button", { name: "Create" }));
			}),
		leave: () => act(() => rerender(page(false))),
	};
}

test("a creation leads to the new item, or offers it once the person is elsewhere", async () => {
	const show = vi.fn();
	const { send: create, leave } = form(
		() => new Promise((done) => setTimeout(() => done(show), 600)),
	);
	await create();
	await wait(700);
	expect(show).toHaveBeenLastCalledWith(false);
	expect(within(only()).queryByText("Open")).toBeNull();

	await create();
	leave();
	await wait(700);
	expect(show).toHaveBeenCalledTimes(1);
	const card = cards().at(0) as HTMLElement;
	expect(title(card)).toBe("nixos created");
	await press(card, "Open");
	expect(show).toHaveBeenLastCalledWith(true);
});

test("a refused creation stays in its form, or waits in a toast once it was left", async () => {
	const submit = vi.fn(
		() =>
			new Promise<never>((_, fail) =>
				setTimeout(() => fail(new Error("Name already in use")), 600),
			),
	);
	const { send: create, leave } = form(submit);
	await create();
	await wait(700);
	expect(screen.getByRole("alert").textContent).toBe("Name already in use");
	await wait(500);
	expect(cards()).toHaveLength(0);

	await create();
	leave();
	await wait(700);
	expect(title(only())).toBe("Could not create nixos");
	await press(only(), "Try again");
	expect(submit).toHaveBeenCalledTimes(3);
});

const running = (metadata: object = {}) => ({
	type: "sync",
	metadata: { status_code: 103, ...metadata },
});

test("a long operation gives the page back, goes on without it and can be cancelled", async () => {
	let answer: object = running({
		may_cancel: true,
		metadata: { download_progress: "rootfs: 45% (12MB/s)" },
	});
	const calls: string[] = [];
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit = {}) => {
			if (init.method && init.method !== "GET")
				calls.push(`${init.method} ${url}`);
			if (init.method === "POST")
				return Response.json({ type: "async", operation: "/1.0/operations/x" });
			if (!url.includes("/operations/"))
				return Response.json({ type: "sync", metadata: [] });
			await new Promise((done) => setTimeout(done, 1000));
			return Response.json(answer);
		}),
	);
	const onClose = vi.fn();
	const page = (shown: boolean) => (
		<Toaster>
			{shown && (
				<ManageDialog
					kind="rebuild"
					instance={
						{
							name: "nixos",
							project: "default",
							type: "container",
							config: {},
							expanded_devices: {},
						} as never
					}
					onClose={onClose}
					onChanged={vi.fn()}
					onDeleted={vi.fn()}
				/>
			)}
		</Toaster>
	);
	const { rerender } = render(page(true));
	await wait(50);
	fireEvent.click(screen.getByRole("combobox", { name: "Image" }));
	await wait(50);
	await act(async () => {
		fireEvent.click(screen.getByRole("option", { name: "Empty disk" }));
		await vi.advanceTimersByTimeAsync(50);
	});
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Rebuild" }));
		await vi.advanceTimersByTimeAsync(20);
	});
	expect(onClose).toHaveBeenCalled();
	act(() => rerender(page(false)));
	await wait(1500);
	const card = only();
	expect(title(card)).toBe("Rebuilding nixos");
	expect(card.querySelector(".toast-percent")?.textContent).toBe("45%");
	expect(card.textContent).toContain("12MB/s");
	expect(card.textContent).not.toContain("rootfs");
	await press(card, "Cancel");
	expect(calls.at(-1)).toBe("DELETE /1.0/operations/x");
	answer = {
		type: "sync",
		metadata: { status_code: 401, err: "Operation cancelled" },
	};
	await wait(2500);
	expect(title(only())).toBe("Cancelled: Rebuilding nixos");
});

test("what Incus refuses at once is thrown to the form, without a toast", async () => {
	render(<Toaster />);
	const after = vi.fn();
	const refused = handOver(
		words,
		() => Promise.reject(new Error("Name already in use")),
		after,
	);
	await expect(refused).rejects.toThrow("Name already in use");
	await wait(500);
	expect(cards()).toHaveLength(0);
	expect(after).not.toHaveBeenCalled();
});

test("a batch of instances counts in one toast and tries again only what failed", async () => {
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string) => {
			await new Promise((done) =>
				setTimeout(done, url.includes("/b/") ? 1500 : 600),
			);
			return url.includes("/b/")
				? Response.json(
						{ type: "error", error: "Instance is busy" },
						{ status: 500 },
					)
				: Response.json({ type: "sync", metadata: null });
		}),
	);
	render(<Toaster />);
	const retry = vi.fn();
	const targets = ["a", "b", "c"].map((name) => ({ name, project: "default" }));
	void changePower(targets, "stop", { retry }).catch(() => {});
	await wait(700);
	expect(title(only())).toBe("Stopping 3 instances");
	expect(only().textContent).toContain("2 of 3");
	await wait(1000);
	expect(title(only())).toBe("Could not stop b");
	await press(only(), "Try again");
	expect(retry).toHaveBeenCalledWith([targets[1]]);
});
