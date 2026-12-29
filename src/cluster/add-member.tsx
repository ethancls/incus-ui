// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { message } from "@/instance/api";
import { Field } from "@/instance/ui";
import { Copy, Dialog } from "@/layout/controls";
import { createJoinToken } from "./api.ts";

function Command({ label, value }: { label: string; value: string }) {
	return (
		<div>
			<p className="mb-1 text-[13px] text-muted-foreground">{label}</p>
			<div className="max-h-32 overflow-y-auto font-mono text-[13px]">
				<Copy value={value} />
			</div>
		</div>
	);
}

/** The token is only ever held here, so closing the window loses it. */
export function AddMember({ onClose }: { onClose(): void }) {
	const [token, setToken] = useState<string>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	return (
		<Dialog
			title="Add member"
			size="medium"
			keepOnOutsidePress
			onClose={onClose}
			footer={
				<>
					<button type="button" className="control" onClick={onClose}>
						{token ? "Done" : "Cancel"}
					</button>
					{!token && (
						<button
							type="submit"
							form="add-member"
							disabled={busy}
							className="control primary disabled:opacity-50"
						>
							<span className={busy ? "animate-pulse" : ""}>Create token</span>
						</button>
					)}
				</>
			}
		>
			<form
				id="add-member"
				className="space-y-4 text-sm"
				onSubmit={async (event) => {
					event.preventDefault();
					const name = String(new FormData(event.currentTarget).get("name"));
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
					<>
						<Command
							label="Run on the new server"
							value="sudo incus admin init"
						/>
						<Command label="Join token, shown once" value={token} />
					</>
				) : (
					<Field label="Server name">
						<input name="name" required className="input" />
					</Field>
				)}
				{error && (
					<p role="alert" className="break-words text-destructive">
						{error}
					</p>
				)}
			</form>
		</Dialog>
	);
}
