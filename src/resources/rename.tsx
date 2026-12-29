// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { message } from "@/instance/api";
import { post } from "./editing/api.ts";
import { Failure, Label } from "./editing/ui.tsx";

/** The name, edited in place; renaming is a POST and `done` moves the view to it. */
export function Rename({
	url,
	name,
	done,
}: {
	url: string;
	name: string;
	done(next: string): void;
}) {
	const [next, setNext] = useState(name);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const changed = next.trim() !== "" && next.trim() !== name;
	return (
		<form
			className="space-y-3"
			onSubmit={async (event) => {
				event.preventDefault();
				if (!changed) return;
				setBusy(true);
				setError(undefined);
				try {
					await post(url, { name: next.trim() });
					done(next.trim());
				} catch (cause) {
					setError(message(cause));
					setBusy(false);
				}
			}}
		>
			<div className="flex items-end gap-2">
				<label className="block min-w-0 flex-1">
					<Label>Name</Label>
					<input
						className="input"
						spellCheck={false}
						value={next}
						onChange={(event) => setNext(event.target.value)}
					/>
				</label>
				{changed && (
					<button type="submit" disabled={busy} className="control primary">
						{busy ? "Renaming" : "Rename"}
					</button>
				)}
			</div>
			{error && <Failure>{error}</Failure>}
		</form>
	);
}
