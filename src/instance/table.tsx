// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from "react";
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
}: {
	label: string;
	rows: T[] | undefined;
	error?: string;
	columns: Column<T>[];
	rowKey(row: T): string;
	actions(row: T): ReactNode;
	toolbar?: ReactNode;
}) {
	return (
		<div className="space-y-4">
			{toolbar && <div className="flex justify-end gap-2">{toolbar}</div>}
			{error && <Failure>{error}</Failure>}
			{rows?.length || (!rows && !error) ? (
				<div className="relative min-w-0 overflow-hidden">
					<DataTable
						label={label}
						loading={!rows}
						rows={rows ?? []}
						columns={columns}
						rowKey={rowKey}
						rowLabel={rowKey}
						actions={actions}
					/>
				</div>
			) : (
				rows && <Empty>No {label.toLowerCase()} yet</Empty>
			)}
		</div>
	);
}
