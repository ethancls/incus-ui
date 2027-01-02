// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ComponentType, ReactNode } from "react";
import { useT } from "@/i18n";
import { type Column, DataTable } from "@/layout/data-table";
import { useReadOnly } from "@/layout/read-only";
import type { Removal } from "@/layout/removal";
import { Empty } from "@/monitoring/panels";
import { Failure } from "./ui.tsx";

/** A list with its skeleton, empty state and Incus's refusal. */
export function ListTab<T>({
	label,
	rows,
	error,
	columns,
	rowKey,
	rowLabel,
	actions,
	removal,
	emptyIcon,
	empty,
}: {
	label: string;
	rows: T[] | undefined;
	error?: string;
	columns: Column<T>[];
	rowKey(row: T): string;
	rowLabel(row: T): string;
	actions(row: T): ReactNode;
	removal: Removal;
	emptyIcon?: ComponentType<{ className?: string }>;
	/** Overrides the empty state, for example when a search matches nothing. */
	empty?: ReactNode;
}) {
	const t = useT();
	const readOnly = useReadOnly();
	return (
		<div className="space-y-4">
			{error && <Failure>{error}</Failure>}
			{(rows || !error) && (
				<div className="relative min-w-0 overflow-hidden">
					<DataTable
						label={label}
						loading={!rows}
						rows={rows ?? []}
						columns={columns}
						rowKey={rowKey}
						rowLabel={rowLabel}
						selected={removal.selected}
						onSelect={readOnly ? undefined : removal.onSelect}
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
