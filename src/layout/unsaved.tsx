// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useBlocker } from "@tanstack/react-router";
import { LeavePrompt, useDrawerClosing } from "./controls";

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
	const closing = useDrawerClosing();
	const blocker = useBlocker({
		shouldBlockFn: () => dirty && !closing?.closing,
		enableBeforeUnload: () => dirty,
		withResolver: true,
	});
	if (blocker.status !== "blocked") return null;
	return (
		<LeavePrompt
			title={title}
			description={description}
			onKeep={() => blocker.reset()}
			onDiscard={() => blocker.proceed()}
			onSave={onSave}
			onSaved={() => blocker.proceed()}
		/>
	);
}
