// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { message } from "@/instance/api";
import { Copy, Drawer, DrawerCancel } from "@/layout/controls";
import { Secret } from "@/layout/secret";
import { BusyLabel } from "@/layout/spinner";
import { createJoinToken } from "./api.ts";
import { Labelled } from "./form.tsx";

function Command({ label, value }: { label: string; value: string }) {
	return (
		<Labelled label={label}>
			<div className="max-h-32 overflow-y-auto font-mono text-[13px]">
				<Copy mono value={value} />
			</div>
		</Labelled>
	);
}

/** The token is only ever held here, so closing the drawer loses it. */
export function AddMember({ onClose }: { onClose(): void }) {
	const t = useT();
	const [token, setToken] = useState<string>();
	const [name, setName] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	return (
		<Drawer
			title={t("Add member")}
			open
			onClose={onClose}
			dirty={!token && name !== ""}
		>
			<form
				className="space-y-4 text-sm"
				onSubmit={async (event) => {
					event.preventDefault();
					setBusy(true);
					setError(undefined);
					try {
						setToken(await createJoinToken(name));
					} catch (cause) {
						setError(message(cause));
					}
					setBusy(false);
				}}
			>
				{token ? (
					<div className="space-y-4">
						<Command
							label={t("Run on the new server")}
							value="sudo incus admin init"
						/>
						<Labelled label={t("Join token, shown once")}>
							<div className="max-h-32 overflow-y-auto font-mono text-[13px]">
								<Secret name={t("the token")} value={token} />
							</div>
						</Labelled>
					</div>
				) : (
					<Labelled label={t("Server name")}>
						<input
							name="name"
							required
							aria-label={t("Server name")}
							className="input"
							value={name}
							onChange={(event) => setName(event.target.value)}
						/>
					</Labelled>
				)}
				{error && (
					<p role="alert" className="break-words text-destructive">
						{error}
					</p>
				)}
				<div className="flex justify-end gap-2">
					<DrawerCancel>{token ? t("Done") : t("Cancel")}</DrawerCancel>
					{!token && (
						<button
							type="submit"
							disabled={busy}
							aria-busy={busy}
							className="control primary disabled:opacity-50"
						>
							<BusyLabel busy={busy}>{t("Create token")}</BusyLabel>
						</button>
					)}
				</div>
			</form>
		</Drawer>
	);
}
