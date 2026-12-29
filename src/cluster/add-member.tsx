// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { message } from "@/instance/api";
import { Field } from "@/instance/ui";
import { Dialog } from "@/layout/controls";
import { CheckIcon, CopyIcon } from "@/layout/icons";
import { createJoinToken } from "./api.ts";

function Copy({ label, value }: { label: string; value: string }) {
	const [copied, setCopied] = useState(false);
	const Icon = copied ? CheckIcon : CopyIcon;
	return (
		<div>
			<p className="mb-1 text-[13px] text-muted-foreground">{label}</p>
			<button
				type="button"
				aria-label={`Copy ${label.toLowerCase()}`}
				className="control h-auto! w-full justify-between gap-3 py-2 text-left"
				onClick={() =>
					navigator.clipboard.writeText(value).then(
						() => setCopied(true),
						() => setCopied(false),
					)
				}
			>
				<code className="max-h-32 min-w-0 overflow-y-auto break-all whitespace-normal">
					{value}
				</code>
				<Icon className="size-4 shrink-0 text-muted-foreground" />
			</button>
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
						<Copy label="Run on the new server" value="sudo incus admin init" />
						<Copy label="Join token, shown once" value={token} />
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
