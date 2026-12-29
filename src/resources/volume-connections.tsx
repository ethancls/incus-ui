// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { translate, useT } from "@/i18n";
import { message } from "@/instance/api";
import { useLoad } from "@/instance/use-load";
import { Checkbox, Copy, Dialog, Drawer } from "@/layout/controls";
import { RebuildIcon } from "@/layout/icons";
import { post } from "./editing/api.ts";
import { Failure } from "./editing/ui.tsx";

/** Incus answers a plain GET when the request lacks the protocol upgrade it expects. */
const UPGRADE_REFUSAL = "Missing or invalid upgrade header";

/** Checks that the endpoint is reachable and allowed without completing the upgrade. */
async function probe(url: string, signal: AbortSignal): Promise<true> {
	const response = await fetch(url, {
		credentials: "include",
		cache: "no-store",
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

function ConnectionDetails({
	url,
	protocol,
}: {
	url: string;
	protocol: "nbd" | "sftp";
}) {
	const t = useT();
	const { error } = useLoad(url, (signal) => probe(url, signal));
	const absolute =
		typeof window === "undefined" ? url : `${window.location.origin}${url}`;
	return (
		<div className="space-y-4 text-sm">
			{error && <Failure>{error}</Failure>}
			<div>
				<p className="text-[13px] text-muted-foreground">{t("Connection")}</p>
				<div className="mt-1">
					<Copy value={absolute} />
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
			<p className="text-[13px] text-muted-foreground">
				{t("Incus upgrades this connection to")} {protocol.toUpperCase()}.
			</p>
		</div>
	);
}

export function NbdAction({ url, name }: { url: string; name: string }) {
	const t = useT();
	const [open, setOpen] = useState(false);
	const [writable, setWritable] = useState(false);
	const endpoint = writable
		? `${url}${url.includes("?") ? "&" : "?"}writable=1`
		: url;
	return (
		<>
			<button type="button" className="control" onClick={() => setOpen(true)}>
				NBD
			</button>
			{open && (
				<Drawer
					title={t("NBD {name}", { name: name })}
					open
					onClose={() => setOpen(false)}
				>
					<div className="space-y-4">
						<Checkbox
							label={t("Writable")}
							checked={writable}
							onChange={setWritable}
						/>
						<ConnectionDetails url={endpoint} protocol="nbd" />
					</div>
				</Drawer>
			)}
		</>
	);
}

export function SftpAction({ url, name }: { url: string; name: string }) {
	const t = useT();
	const [open, setOpen] = useState(false);
	return (
		<>
			<button type="button" className="control" onClick={() => setOpen(true)}>
				SFTP
			</button>
			{open && (
				<Drawer
					title={t("SFTP {name}", { name: name })}
					open
					onClose={() => setOpen(false)}
				>
					<ConnectionDetails url={url} protocol="sftp" />
				</Drawer>
			)}
		</>
	);
}

export function RebuildAction({
	url,
	name,
	onDone,
}: {
	url: string;
	name: string;
	onDone(): void;
}) {
	const t = useT();
	const [open, setOpen] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	return (
		<>
			<button type="button" className="control" onClick={() => setOpen(true)}>
				<RebuildIcon className="size-4 text-primary" />
				{t("Rebuild")}
			</button>
			{open && (
				<Dialog
					title={t("Rebuild {name}?", { name: name })}
					onClose={() => {
						if (!busy) setOpen(false);
					}}
					footer={
						<>
							<button
								type="button"
								className="control"
								disabled={busy}
								onClick={() => setOpen(false)}
							>
								{t("Cancel")}
							</button>
							<button
								type="button"
								className="control text-destructive! disabled:opacity-50"
								disabled={busy}
								onClick={async () => {
									setBusy(true);
									setError(undefined);
									try {
										await post(url, {});
										setBusy(false);
										setOpen(false);
										onDone();
									} catch (cause) {
										setError(message(cause));
										setBusy(false);
									}
								}}
							>
								{busy ? t("Rebuilding") : t("Rebuild")}
							</button>
						</>
					}
				>
					<p className="text-muted-foreground">
						{t(
							"The volume is wiped and recreated empty. This cannot be undone.",
						)}
					</p>
					{error && (
						<div className="mt-3">
							<Failure>{error}</Failure>
						</div>
					)}
				</Dialog>
			)}
		</>
	);
}
