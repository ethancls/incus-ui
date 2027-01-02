// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { CheckedConnection } from "@/instance/connection-details";
import { Checkbox, ConfirmDialog, Drawer } from "@/layout/controls";
import { RebuildIcon } from "@/layout/icons";
import { handOver } from "@/layout/task";
import { post } from "./editing/api.ts";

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
	return (
		<>
			<button type="button" className="control" onClick={() => setOpen(true)}>
				<RebuildIcon className="size-4 text-muted-foreground" />
				{t("Rebuild")}
			</button>
			{open && (
				<ConfirmDialog
					title={t("Rebuild {name}?", { name: name })}
					submit={t("Rebuild")}
					onClose={() => setOpen(false)}
					onConfirm={async () => {
						await handOver(
							{
								icon: RebuildIcon,
								title: t("Rebuilding {name}", { name }),
								done: t("{name} rebuilt", { name }),
								failed: t("Could not rebuild {name}", { name }),
								confirm: true,
							},
							(report) => post(url, {}, report),
							onDone,
						);
					}}
				>
					<p className="text-muted-foreground">
						{t(
							"The volume is wiped and recreated empty. This cannot be undone.",
						)}
					</p>
				</ConfirmDialog>
			)}
		</>
	);
}
