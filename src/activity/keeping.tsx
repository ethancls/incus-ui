// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from "react";
import { statusLabel, translate, useT } from "@/i18n";
import { Info } from "@/layout/controls";
import { Status } from "@/monitoring/panels";

/** What one container keeps: whether it runs, then its settings on the same two columns. */
export function Keeping({
	label,
	about,
	page,
	info,
	state,
	enabled,
	working,
	children,
}: {
	label: string;
	about: string;
	page?: string;
	info: ReactNode;
	/** The status of the container. */
	state?: string;
	enabled: boolean;
	/** The change under way. */
	working?: string;
	/** Pairs of a term and its value. */
	children?: ReactNode;
}) {
	const t = useT();
	return (
		<dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-3 gap-y-3">
			<dt className="flex items-center gap-1 text-muted-foreground">
				{t(label)}
				<Info about={about} page={page}>
					{info}
				</Info>
			</dt>
			<dd aria-live="polite" className="flex items-center gap-2">
				<Status status={state ?? ""} busy={!!working}>
					{working
						? translate(working)
						: !enabled
							? t("Off")
							: state === "Running"
								? t("On")
								: statusLabel(state ?? "")}
				</Status>
			</dd>
			{children}
		</dl>
	);
}
