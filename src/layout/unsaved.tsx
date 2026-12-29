// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useBlocker } from "@tanstack/react-router";
import { useState } from "react";
import { Dialog } from "./controls";

/**
 * Asks before leaving a page with changes that were not saved.
 * Render it inside the editor while it holds unsaved changes.
 */
export function UnsavedGuard({
	dirty,
	onSave,
	title = "Leave without saving?",
	description = "Your changes have not been saved.",
}: {
	dirty: boolean;
	/** Saves the changes; return false or throw to stay on the page. */
	onSave?(): Promise<unknown> | unknown;
	title?: string;
	description?: string;
}) {
	const blocker = useBlocker({
		shouldBlockFn: () => dirty,
		enableBeforeUnload: () => dirty,
		withResolver: true,
	});
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string>();
	if (blocker.status !== "blocked") return null;
	const stay = () => {
		setError(undefined);
		blocker.reset();
	};
	const save = async () => {
		if (!onSave) return;
		setSaving(true);
		setError(undefined);
		try {
			if ((await onSave()) !== false) blocker.proceed();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : String(cause));
		}
		setSaving(false);
	};
	return (
		<Dialog
			title={title}
			keepOnOutsidePress
			onClose={stay}
			footer={
				<>
					<button
						type="button"
						className="control"
						disabled={saving}
						onClick={stay}
					>
						Keep editing
					</button>
					<button
						type="button"
						className="control text-destructive!"
						disabled={saving}
						onClick={() => blocker.proceed()}
					>
						Discard
					</button>
					{onSave && (
						<button
							type="button"
							className="primary"
							disabled={saving}
							onClick={() => void save()}
						>
							<span className={saving ? "animate-pulse" : ""}>Save</span>
						</button>
					)}
				</>
			}
		>
			<p className="text-muted-foreground">{description}</p>
			{error && (
				<p role="alert" className="mt-2 break-words text-destructive">
					{error}
				</p>
			)}
		</Dialog>
	);
}
