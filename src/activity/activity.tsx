// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useCallback } from "react";
import { useT } from "@/i18n";
import { PageHeader } from "@/layout/page-header";
import { RefreshButton } from "@/monitoring/panels";
import { useResource } from "@/resources/use-resource";
import { readWarnings } from "./api.ts";
import { Events } from "./events.tsx";
import { History } from "./history.tsx";
import { Operations } from "./operations.tsx";
import { isRunning, useActivity } from "./stream.ts";
import { Warnings } from "./warnings.tsx";

export const activityTabs = [
	"operations",
	"events",
	"warnings",
	"history",
] as const;
export type ActivityTab = (typeof activityTabs)[number];

export function Activity({ tab }: { tab: ActivityTab }) {
	const t = useT();
	const { operations, refresh: refreshOperations } = useActivity();
	const warnings = useResource(
		useCallback((_: unknown, signal: AbortSignal) => readWarnings(signal), []),
	);
	const counts: Partial<Record<ActivityTab, number>> = {
		operations: operations?.filter(isRunning).length,
		warnings: warnings.data?.filter(({ status }) => status === "new").length,
	};
	return (
		<>
			<PageHeader title={t("Activity")}>
				<RefreshButton
					onRefresh={() => {
						void refreshOperations();
						warnings.refresh();
					}}
				/>
			</PageHeader>
			<div className="space-y-4">
				<nav aria-label={t("Activity")} className="tabs">
					{activityTabs.map((name) => (
						<Link
							key={name}
							to="/activity"
							search={{ tab: name }}
							replace
							aria-current={tab === name ? "page" : undefined}
							className={`tab capitalize ${tab === name ? "active" : ""}`}
							activeProps={{}}
						>
							{t(name)}
							{!!counts[name] && (
								<span className="ml-1.5 text-muted-foreground tabular-nums">
									{counts[name]}
								</span>
							)}
						</Link>
					))}
				</nav>
				{tab === "operations" && <Operations />}
				{tab === "events" && <Events />}
				{tab === "warnings" && <Warnings {...warnings} />}
				{tab === "history" && <History />}
			</div>
		</>
	);
}
