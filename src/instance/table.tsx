// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ComponentType, ReactNode } from "react";
import { useT } from "@/i18n";
import { type Column, DataTable } from "@/layout/data-table";
import { Empty } from "@/monitoring/panels";
import { Failure } from "./ui.tsx";

/** A list with its toolbar, skeleton, empty state and Incus's refusal. */
export function ListTab<T>({
	label,
	rows,
	error,
	columns,
	rowKey,
	actions,
	toolbar,
	emptyIcon,
	empty,
}: {
	label: string;
	rows: T[] | undefined;
	error?: string;
	columns: Column<T>[];
	rowKey(row: T): string;
	actions(row: T): ReactNode;
	toolbar?: ReactNode;
	emptyIcon?: ComponentType<{ className?: string }>;
	/** Overrides the empty state, for example when a search matches nothing. */
	empty?: ReactNode;
}) {
	const t = useT();
	return (
		<div className="space-y-4">
			{toolbar && <div className="flex justify-end gap-2">{toolbar}</div>}
			{error && <Failure>{error}</Failure>}
			{(rows || !error) && (
				<div className="relative min-w-0 overflow-hidden">
					<DataTable
						label={label}
						loading={!rows}
						rows={rows ?? []}
						columns={columns}
						rowKey={rowKey}
						rowLabel={rowKey}
						actions={actions}
						reveal
						empty={
							empty ?? (
								<Empty icon={emptyIcon}>
									{t("No {noun} yet", { noun: t(label).toLowerCase() })}
								</Empty>
							)
						}
					/>
				</div>
			)}
		</div>
	);
}
