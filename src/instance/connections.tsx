// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useState } from "react";
import { translate, useT } from "@/i18n";
import { Copy, Drawer, Hint } from "@/layout/controls";
import { CheckIcon, TransmissionIcon } from "@/layout/icons";
import {
	type InstanceDetail,
	type InstanceId,
	instancePath,
	message,
} from "./api.ts";
import { Failure, Field, Lines } from "./ui.tsx";
import { useLoad } from "./use-load.ts";

/** Incus answers a plain request when the protocol upgrade header is missing. */
const UPGRADE_REFUSAL = "Missing or invalid upgrade header";

async function probe(
	url: string,
	init: RequestInit,
	signal: AbortSignal,
): Promise<true> {
	const response = await fetch(url, {
		credentials: "include",
		cache: "no-store",
		...init,
		signal,
	});
	if (response.ok) return true;
	const body = await response.json().catch(() => undefined);
	const reason =
		body?.error ||
		translate("Incus answered {status}.", { status: response.status });
	if (reason === UPGRADE_REFUSAL) return true;
	throw new Error(reason);
}

const absolute = (url: string) =>
	typeof window === "undefined" ? url : `${window.location.origin}${url}`;

export function ConnectionDetails({
	url,
	protocol,
	body,
	children,
}: {
	url: string;
	protocol: "nbd" | "sftp" | "tcp";
	body?: unknown;
	children?: ReactNode;
}) {
	const t = useT();
	const { data, error } = useLoad(url, (signal) =>
		probe(
			url,
			body === undefined
				? {}
				: {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify(body),
					},
			signal,
		),
	);
	return (
		<div className="space-y-4 text-sm">
			{error && <Failure>{error}</Failure>}
			{data === undefined && !error && <Lines />}
			{data && (
				<>
					<div>
						<p className="text-[13px] text-muted-foreground">
							{t("Connection")}
						</p>
						<div className="mt-1">
							<Copy value={absolute(url)} />
						</div>
					</div>
					<div>
						<p className="text-[13px] text-muted-foreground">
							{t("Required header")}
						</p>
						<div className="mt-1">
							<Copy value={t("Upgrade: {protocol}", { protocol: protocol })} />
						</div>
					</div>
					{body !== undefined && (
						<div>
							<p className="text-[13px] text-muted-foreground">
								{t("Request body")}
							</p>
							<div className="mt-1">
								<Copy value={JSON.stringify(body)} />
							</div>
						</div>
					)}
					{children}
					<p className="text-[13px] text-muted-foreground">
						{t("Incus upgrades this connection to")} {protocol.toUpperCase()}.
					</p>
				</>
			)}
		</div>
	);
}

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
				<ConnectionDetails
					url={instancePath(instance, "/sftp")}
					protocol="sftp"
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
			<ConnectionDetails url={instancePath(instance, "/nbd")} protocol="nbd">
				{disks.length > 0 && (
					<div>
						<p className="text-[13px] text-muted-foreground">{t("Exports")}</p>
						<div className="mt-1 flex flex-wrap gap-2">
							{disks.map((name) => (
								<Copy key={name} value={name} />
							))}
						</div>
					</div>
				)}
			</ConnectionDetails>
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
		async (signal) => {
			if (!attempt) return undefined;
			return probe(
				url,
				{
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(attempt),
				},
				signal,
			);
		},
	);
	const target = port.trim()
		? `${address.trim()}:${port.trim()}`
		: t("<target>");
	const listen = localPort.trim() ? localPort.trim() : t("<local port>");
	const command = `incus --project ${instance.project} port-forward ${instance.name} ${target} ${listen}`;
	const body = attempt ? JSON.stringify(attempt) : "";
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
							const number = Number(port.trim());
							if (
								!address.trim() ||
								!Number.isInteger(number) ||
								number < 1 ||
								number > 65535
							) {
								setFailure(
									t("Enter a target address and a port from 1 to 65535."),
								);
								return;
							}
							setFailure(undefined);
							setAttempt({ address: address.trim(), port: number });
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
					{result.error && (
						<p role="alert" className="break-words text-destructive">
							{message(result.error)}
						</p>
					)}
					{attempt && result.data && (
						<p className="text-muted-foreground">
							{t("Port forwarding is available for this instance.")}
						</p>
					)}
				</div>
				<div>
					<p className="text-[13px] text-muted-foreground">{t("Connection")}</p>
					<div className="mt-1">
						<Copy value={absolute(url)} />
					</div>
				</div>
				<div>
					<p className="text-[13px] text-muted-foreground">
						{t("Required header")}
					</p>
					<div className="mt-1">
						<Copy value="Upgrade: tcp" />
					</div>
				</div>
				{body && (
					<div>
						<p className="text-[13px] text-muted-foreground">
							{t("Request body")}
						</p>
						<div className="mt-1">
							<Copy value={body} />
						</div>
					</div>
				)}
				<div>
					<p className="text-[13px] text-muted-foreground">{t("Command")}</p>
					<div className="mt-1">
						<Copy value={command} />
					</div>
				</div>
				<p className="text-[13px] text-muted-foreground">
					{t(
						"A browser cannot listen on a local port, so run the command above and keep this page open for its details.",
					)}
				</p>
			</div>
		</Drawer>
	);
}
