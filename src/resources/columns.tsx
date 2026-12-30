// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { formatDate, translate } from "@/i18n";
import type { Column } from "@/layout/data-table";
import { UsedByCell } from "./used-by.tsx";

export const muted = (value: string) => (
	<span className="text-muted-foreground">{value || translate("None")}</span>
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
	priority: 2,
	value: (row) => row.project,
	cell: (row) => muted(row.project),
});

export const usedColumn = <
	T extends { used_by: string[] | null; name?: string },
>(): Column<T> => ({
	key: "used",
	label: translate("Used by"),
	value: (row) => row.used_by?.length ?? 0,
	align: "right",
	cell: (row) => <UsedByCell paths={row.used_by} label={row.name} />,
});

export const dateColumn = <T,>(
	label: string,
	date: (row: T) => string,
): Column<T> => ({
	key: "date",
	label,
	priority: 2,
	value: (row) => Date.parse(date(row)) || undefined,
	cell: (row) => {
		const time = Date.parse(date(row));
		return muted(time > 0 ? formatDate(time, { dateStyle: "medium" }) : "");
	},
});
