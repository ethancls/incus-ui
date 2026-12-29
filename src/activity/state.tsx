// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { statusLabel, useT } from "@/i18n";
import { Glyph } from "@/layout/controls";
import { CheckMarkIcon, MinusIcon, WarningIcon } from "@/layout/icons";
import { Spinner } from "@/layout/spinner";
import type { Entry } from "./entries.ts";

const tone = (entry: Entry) => {
	if (entry.kind === "warning")
		return entry.warning.status === "new" ? "warning" : "quiet";
	return entry.state === "done" && entry.kind === "change"
		? "quiet"
		: entry.state;
};

/** The mark on the line; its shape says the state as much as its colour does. */
export function Dot({ entry }: { entry: Entry }) {
	const kind = tone(entry);
	return (
		<span className="timeline-dot" data-tone={kind} aria-hidden="true">
			{kind === "running" ? (
				<Spinner size="xs" decorative />
			) : kind === "failed" ? (
				<Glyph name="remove" />
			) : kind === "warning" ? (
				<WarningIcon className="size-3.5" />
			) : kind === "done" ? (
				<CheckMarkIcon className="size-3.5" />
			) : kind === "cancelled" ? (
				<MinusIcon className="size-3.5" />
			) : null}
		</span>
	);
}

/** The state in words. */
export function StateLabel({ entry }: { entry: Entry }) {
	const t = useT();
	const text =
		entry.kind === "warning"
			? `${t("Warning")} · ${statusLabel(entry.warning.status)} · ${t(entry.warning.severity)}`
			: entry.kind === "log"
				? `${t("Server log")} · ${entry.event.level}`
				: entry.state === "running"
					? t("Running")
					: entry.state === "failed"
						? t("Failed")
						: entry.state === "cancelled"
							? t("Cancelled")
							: entry.kind === "operation"
								? t("Succeeded")
								: undefined;
	if (!text) return null;
	return (
		<span className="timeline-state" data-tone={tone(entry)}>
			{text}
		</span>
	);
}
