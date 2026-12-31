// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from "react";
import { statusLabel, translate, useT } from "@/i18n";
import { Info } from "@/layout/controls";
import { Status } from "@/monitoring/panels";

/** One setting: its name and its value on one line, at the same place in every card. */
export function KeepingRow({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	const t = useT();
	return (
		<div className="grid min-h-9 grid-cols-[6rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[7rem_minmax(0,1fr)] pointer-coarse:min-h-11">
			<dt className="text-muted-foreground">{t(label)}</dt>
			<dd className="min-w-0">{children}</dd>
		</div>
	);
}

/** What one container keeps: whether it runs and what to do about it, then its settings. */
export function Keeping({
	label,
	logo,
	about,
	page,
	info,
	state,
	enabled,
	working,
	failure,
	actions,
	rows,
	children,
}: {
	label: string;
	logo: string;
	about: string;
	page?: string;
	info: ReactNode;
	/** The status of the container. */
	state?: string;
	enabled: boolean;
	/** The change under way. */
	working?: string;
	failure?: string;
	/** Buttons at the end of the header. */
	actions: ReactNode;
	/** The settings; left out while there is nothing to set. */
	rows?: ReactNode;
	/** What else to know, under the settings. */
	children?: ReactNode;
}) {
	const t = useT();
	return (
		<section className="card space-y-3 p-4">
			<header className="flex flex-wrap items-center gap-x-3 gap-y-2">
				<img src={logo} alt="" className="size-8 shrink-0 object-contain" />
				<div className="min-w-0">
					<h2 className="leading-5 font-medium">{t(label)}</h2>
					<div aria-live="polite" className="text-[13px] leading-5">
						<Status status={state ?? ""} busy={!!working}>
							{working
								? translate(working)
								: !enabled
									? t("Off")
									: state === "Running"
										? t("On")
										: statusLabel(state ?? "")}
						</Status>
					</div>
				</div>
				<Info about={about} page={page}>
					{info}
				</Info>
				<div className="ml-auto flex gap-2">{actions}</div>
			</header>
			{failure && (
				<p role="alert" className="break-words text-destructive">
					{failure}
				</p>
			)}
			{rows && <dl className="space-y-2 border-t pt-3">{rows}</dl>}
			{children}
		</section>
	);
}
