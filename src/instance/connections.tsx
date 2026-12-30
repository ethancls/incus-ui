// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { Copy, Drawer, Hint } from "@/layout/controls";
import { CheckIcon, TransmissionIcon } from "@/layout/icons";
import { type InstanceDetail, type InstanceId, instancePath } from "./api.ts";
import {
	ask,
	CheckedConnection,
	ConnectionDetails,
	Detail,
	Outcome,
} from "./connection-details.tsx";
import { SftpAccess } from "./sftp.tsx";
import { Field } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

export function SftpConnectionButton({ instance }: { instance: InstanceId }) {
	const t = useT();
	const [open, setOpen] = useState(false);
	return (
		<>
			<Hint text={t("SFTP connection")}>
				<button
					type="button"
					className="control px-2!"
					aria-label={t("SFTP connection")}
					onClick={() => setOpen(true)}
				>
					<TransmissionIcon className="size-4 text-primary" />
					<span className="max-sm:hidden">SFTP</span>
				</button>
			</Hint>
			<Drawer
				title={t("SFTP, {name}", { name: instance.name })}
				open={open}
				onClose={() => setOpen(false)}
			>
				<SftpAccess
					url={instancePath(instance, "/sftp")}
					serve={`incus file mount ${instance.name} --project ${instance.project}`}
					mount={`mkdir -p ${instance.name} && incus file mount ${instance.name}/ ${instance.name} --project ${instance.project}`}
				/>
			</Drawer>
		</>
	);
}

export function NbdConnection({ instance }: { instance: InstanceDetail }) {
	const t = useT();
	const disks = Object.entries(instance.devices)
		.filter(([, device]) => device.type === "disk")
		.map(([name]) => name);
	const running = instance.status === "Running";
	return (
		<div className="space-y-4">
			{!running && (
				<p className="text-[13px] text-muted-foreground">
					{t("Only available while the virtual machine is running.")}
				</p>
			)}
			<CheckedConnection
				url={instancePath(instance, "/nbd")}
				protocol="nbd"
				command={`incus low-level nbd ${instance.name} --project ${instance.project}`}
			>
				{disks.length > 0 && (
					<Detail label={t("Exports")}>
						{disks.map((name) => (
							<Copy key={name} value={name} />
						))}
					</Detail>
				)}
			</CheckedConnection>
		</div>
	);
}

export function PortForwardDrawer({
	instance,
	onClose,
}: {
	instance: InstanceDetail;
	onClose(): void;
}) {
	const t = useT();
	const url = instancePath(instance, "/port-forward");
	const [address, setAddress] = useState("127.0.0.1");
	const [port, setPort] = useState("");
	const [localPort, setLocalPort] = useState("");
	const [attempt, setAttempt] = useState<{ address: string; port: number }>();
	const [failure, setFailure] = useState<string>();
	const result = useLoad(
		attempt ? `${url}:${attempt.address}:${attempt.port}` : "idle",
		async (signal) => (attempt ? ask(url, attempt, signal) : undefined),
	);
	const host = address.trim();
	const number = Number(port.trim());
	const valid =
		host !== "" && Number.isInteger(number) && number >= 1 && number <= 65535;
	const body = { address: host, port: number };
	const target = valid
		? `${host.includes(":") ? `[${host}]` : host}:${number}`
		: t("<target>");
	const listen = localPort.trim() || t("<local port>");
	const command = `incus port-forward ${instance.name} ${target} ${listen} --project ${instance.project}`;
	const dirty = address !== "127.0.0.1" || port !== "" || localPort !== "";
	return (
		<Drawer
			title={t("Port forward, {name}", { name: instance.name })}
			open
			onClose={onClose}
			dirty={dirty}
		>
			<div className="space-y-4 text-sm">
				<Field label={t("Target address")}>
					<input
						className="input"
						value={address}
						aria-label={t("Target address")}
						placeholder="127.0.0.1"
						onChange={(event) => {
							setAddress(event.target.value);
							setAttempt(undefined);
							setFailure(undefined);
						}}
					/>
				</Field>
				<Field label={t("Target port")}>
					<input
						className="input"
						value={port}
						aria-label={t("Target port")}
						inputMode="numeric"
						placeholder="80"
						onChange={(event) => {
							setPort(event.target.value);
							setAttempt(undefined);
							setFailure(undefined);
						}}
					/>
				</Field>
				<Field label={t("Local port")}>
					<input
						className="input"
						value={localPort}
						aria-label={t("Local port")}
						inputMode="numeric"
						placeholder="8080"
						onChange={(event) => setLocalPort(event.target.value)}
					/>
				</Field>
				<div className="flex flex-wrap items-center gap-2">
					<button
						type="button"
						className="control"
						onClick={() => {
							if (!valid) {
								setFailure(
									t("Enter a target address and a port from 1 to 65535."),
								);
								return;
							}
							setFailure(undefined);
							setAttempt(body);
						}}
					>
						<CheckIcon className="size-4 text-primary" />
						{t("Check")}
					</button>
					{failure && (
						<p role="alert" className="break-words text-destructive">
							{failure}
						</p>
					)}
				</div>
				<Outcome answer={result.data} error={result.error} />
				<ConnectionDetails
					url={url}
					protocol="tcp"
					command={command}
					body={valid ? body : undefined}
				/>
				<p className="text-[13px] text-muted-foreground">
					{t(
						"A browser cannot listen on a local port, so run the command above and keep this page open for its details.",
					)}
				</p>
			</div>
		</Drawer>
	);
}
