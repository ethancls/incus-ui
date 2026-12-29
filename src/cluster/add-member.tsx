// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { message } from "@/instance/api";
import { Copy, Drawer } from "@/layout/controls";
import { createJoinToken } from "./api.ts";
import { Labelled } from "./form.tsx";

function Command({ label, value }: { label: string; value: string }) {
	return (
		<Labelled label={label}>
			<div className="max-h-32 overflow-y-auto font-mono text-[13px]">
				<Copy value={value} />
			</div>
		</Labelled>
	);
}

/** The token is only ever held here, so closing the drawer loses it. */
export function AddMember({ onClose }: { onClose(): void }) {
	const [token, setToken] = useState<string>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	return (
		<Drawer title="Add member" open onClose={onClose}>
			<form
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
					<div className="space-y-4">
						<Command
							label="Run on the new server"
							value="sudo incus admin init"
						/>
						<Command label="Join token, shown once" value={token} />
					</div>
				) : (
					<Labelled label="Server name">
						<input
							name="name"
							required
							aria-label="Server name"
							className="input"
						/>
					</Labelled>
				)}
				{error && (
					<p role="alert" className="break-words text-destructive">
						{error}
					</p>
				)}
				<div className="flex justify-end gap-2">
					<button type="button" className="control" onClick={onClose}>
						{token ? "Done" : "Cancel"}
					</button>
					{!token && (
						<button
							type="submit"
							disabled={busy}
							className="control primary disabled:opacity-50"
						>
							<span className={busy ? "animate-pulse" : ""}>Create token</span>
						</button>
					)}
				</div>
			</form>
		</Drawer>
	);
}
