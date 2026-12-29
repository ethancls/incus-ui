// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { AddButton, RemoveButton, Select } from "@/layout/controls";
import type { Devices } from "./editing/api.ts";
import { useKeys } from "./editing/keys.ts";
import { ConfigEditor } from "./editing/parts.tsx";
import { options } from "./editing/ui.tsx";

const sections: Record<string, string> = {
	disk: "disk",
	nic: "nic_*",
	gpu: "gpu_*",
	proxy: "proxy",
	usb: "usb",
	"unix-char": "unix-char-block",
	"unix-block": "unix-char-block",
	"unix-hotplug": "unix-hotplug",
	pci: "pci",
	tpm: "tpm",
	infiniband: "infiniband",
	none: "none",
};

interface Device {
	id: number;
	name: string;
	options: Record<string, string>;
}

let lastId = 0;

function DeviceFields({
	device,
	onChange,
}: {
	device: Device;
	onChange(options: Record<string, string>): void;
}) {
	const t = useT();
	const type = device.options.type ?? "disk";
	const keys = useKeys(`devices:${sections[type] ?? "none"}`);
	return (
		<ConfigEditor
			label={t("Options")}
			value={device.options}
			keys={keys}
			hidden={(key) => key === "type" || key === "name"}
			onChange={onChange}
		/>
	);
}

export function DevicesEditor({
	value,
	onChange,
}: {
	value: Devices | null | undefined;
	onChange(next: Devices): void;
}) {
	const t = useT();
	const [devices, setDevices] = useState<Device[]>(() =>
		Object.entries(value ?? {}).map(([name, options]) => ({
			id: ++lastId,
			name,
			options,
		})),
	);
	const change = (next: Device[]) => {
		setDevices(next);
		onChange(
			Object.fromEntries(next.map(({ name, options }) => [name, options])),
		);
	};
	return (
		<fieldset className="space-y-3">
			<legend className="mb-2 text-sm font-medium">{t("Devices")}</legend>
			{devices.map((device) => {
				const edit = (next: Partial<Device>) =>
					change(
						devices.map((item) =>
							item.id === device.id ? { ...item, ...next } : item,
						),
					);
				const twice = devices.some(
					(other) => other.id !== device.id && other.name === device.name,
				);
				const label = device.name || "new device";
				return (
					<div key={device.id} className="space-y-3 border-b pb-4">
						<div className="flex items-center gap-2">
							<input
								ref={(input) =>
									input?.setCustomValidity(
										twice ? t("Two devices have this name") : "",
									)
								}
								aria-label={t("Device name")}
								placeholder={t("Name")}
								required
								spellCheck={false}
								className="input min-w-0 flex-1"
								value={device.name}
								onChange={(e) => edit({ name: e.target.value })}
							/>
							<Select
								label={t("Type of {label}", { label: label })}
								className="w-36!"
								value={device.options.type}
								options={options(Object.keys(sections))}
								onChange={(next) =>
									edit({ options: { ...device.options, type: next } })
								}
							/>
							<RemoveButton
								label={t("Remove {label}", { label: label })}
								onClick={() =>
									change(devices.filter((item) => item.id !== device.id))
								}
							/>
						</div>
						{/* A new type brings new suggestions but keeps what was typed. */}
						<DeviceFields
							device={device}
							onChange={(options) =>
								edit({
									options: { type: device.options.type, ...options },
								})
							}
						/>
					</div>
				);
			})}
			<AddButton
				onClick={() =>
					change([
						...devices,
						{ id: ++lastId, name: "", options: { type: "disk" } },
					])
				}
			>
				{t("Device")}
			</AddButton>
		</fieldset>
	);
}
