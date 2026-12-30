// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { message } from "@/instance/api";
import { CheckedConnection } from "@/instance/connection-details";
import { SftpAccess } from "@/instance/sftp";
import { Checkbox, Dialog, Drawer } from "@/layout/controls";
import { RebuildIcon } from "@/layout/icons";
import { BusyLabel } from "@/layout/spinner";
import { post } from "./editing/api.ts";
import { Failure } from "./editing/ui.tsx";

interface ConnectionAction {
	url: string;
	name: string;
	/** The command that opens the same connection. */
	command: string;
}

export function NbdAction({ url, name, command }: ConnectionAction) {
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
						<CheckedConnection
							url={endpoint}
							protocol="nbd"
							command={writable ? `${command} --writable` : command}
						/>
					</div>
				</Drawer>
			)}
		</>
	);
}

export function SftpAction({ url, name, command }: ConnectionAction) {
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
					<SftpAccess
						url={url}
						serve={command}
						mount={`mkdir -p ${name} && ${command.replace(" --project", ` ${name} --project`)}`}
					/>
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
				<RebuildIcon className="size-4 text-muted-foreground" />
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
								aria-busy={busy}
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
								<BusyLabel busy={busy}>{t("Rebuild")}</BusyLabel>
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
