// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import {
	DeviceList,
	type DeviceRow,
	DevicesEditor,
} from "../../src/resources/devices-editor.tsx";

// The creation form pulls in the build's virtual client module.
vi.mock("@/create/form", () => ({
	Advanced: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/create/common", () => ({
	usePools: () => ({ data: [] }),
	useNetworks: () => ({ data: [] }),
}));
vi.mock("@/create/api", () => ({
	path: () => "",
	useList: () => ({ data: [] }),
}));

afterEach(cleanup);

let latest: DeviceRow[] = [];

function Editor({ vm }: { vm: boolean }) {
	const [rows, setRows] = useState<DeviceRow[]>([]);
	latest = rows;
	return (
		<DeviceList rows={rows} onChange={setRows} project="default" vm={vm} />
	);
}

function expose(vm: boolean) {
	render(<Editor vm={vm} />);
	fireEvent.click(screen.getByRole("button", { name: "Expose a port" }));
	fireEvent.change(screen.getByLabelText("Server port"), {
		target: { value: "8080" },
	});
	fireEvent.change(screen.getByLabelText("Instance port"), {
		target: { value: "80" },
	});
	return latest[0];
}

test("exposes a container port through a proxy device", () => {
	const device = expose(false);
	expect(device.name).toBe("port1");
	expect(device.options).toEqual({
		type: "proxy",
		listen: "tcp:0.0.0.0:8080",
		connect: "tcp:127.0.0.1:80",
	});
});

test("keeps the port form when something other than a digit is typed", () => {
	expose(false);
	fireEvent.change(screen.getByLabelText("Server port"), {
		target: { value: "80a" },
	});
	expect(screen.getByLabelText("Server port")).toBeTruthy();
	expect(latest[0].options.listen).toBe("tcp:0.0.0.0:80");
});

test("uses NAT for a virtual machine, which Incus requires", () => {
	expect(expose(true).options).toEqual({
		type: "proxy",
		listen: "tcp:0.0.0.0:8080",
		connect: "tcp:0.0.0.0:80",
		nat: "true",
	});
});

test("a profile says its port has no NAT, an instance does not", () => {
	const warning = /a virtual machine needs NAT/;
	expose(false);
	expect(screen.queryByText(warning)).toBeNull();
	cleanup();
	render(
		<DevicesEditor
			value={{
				port1: {
					type: "proxy",
					listen: "tcp:0.0.0.0:8080",
					connect: "tcp:127.0.0.1:80",
				},
			}}
			onChange={vi.fn()}
			project="default"
		/>,
	);
	expect(screen.getByText(warning)).toBeTruthy();
});
