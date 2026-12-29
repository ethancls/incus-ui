// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { Column } from "@/layout/data-table";

export const muted = (value: string) => (
	<span className="text-muted-foreground">{value || "None"}</span>
);

export const scopedKey = (row: {
	project: string;
	name: string;
	pool?: string;
	type?: string;
}) => [row.project, row.pool, row.type, row.name].join("/");

export const nameColumn = <T extends { name: string }>(): Column<T> => ({
	key: "name",
	label: "Name",
	value: (row) => row.name,
});

export const projectColumn = <T extends { project: string }>(): Column<T> => ({
	key: "project",
	label: "Project",
	value: (row) => row.project,
	cell: (row) => muted(row.project),
});

export const usedColumn = <
	T extends { used_by: string[] | null },
>(): Column<T> => ({
	key: "used",
	label: "Used by",
	value: (row) => row.used_by?.length ?? 0,
	align: "right",
});

export const dateColumn = <T,>(
	label: string,
	date: (row: T) => string,
): Column<T> => ({
	key: "date",
	label,
	value: (row) => Date.parse(date(row)) || undefined,
	cell: (row) => {
		const time = Date.parse(date(row));
		return muted(time > 0 ? new Date(time).toLocaleDateString() : "");
	},
});
