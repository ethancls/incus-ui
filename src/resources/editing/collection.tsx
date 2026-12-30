// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useState } from "react";
import { useT } from "@/i18n";
import { list } from "@/instance/api";
import { useLoad } from "@/instance/use-load";
import { ConfirmDialog, Glyph } from "@/layout/controls";
import type { Column } from "@/layout/data-table";
import { DeleteIcon } from "@/layout/icons";
import { destroy, post } from "./api.ts";
import { AddButton } from "./parts.tsx";
import { IconAction, InlineForm, ListTab } from "./ui.tsx";

/** Objects that live inside another one: a list, a creation dialog and, on a click, their editor. */
export function Collection<T>({
	label,
	noun,
	url,
	read = url,
	columns,
	id,
	title = id,
	item,
	create,
	editor,
	actions,
	removable = () => true,
	warning,
	onChange,
	form,
}: {
	label: string;
	noun: string;
	/** Where to create; a query string is kept on every address. */
	url: string;
	read?: string;
	columns: Column<T>[];
	id(row: T): string;
	title?(row: T): string;
	/** Address of one row. */
	item?(row: T): string;
	create?: {
		fields: ReactNode;
		body(form: FormData): unknown;
	};
	editor?(row: T, refresh: () => void): ReactNode;
	actions?(row: T, refresh: () => void): ReactNode;
	removable?(row: T): boolean;
	warning?: string;
	onChange?(): void;
	/** A form opened from one of the actions, shown with the forms of the list. */
	form?: ReactNode;
}) {
	const t = useT();
	const [base, query] = url.split("?");
	const address =
		item ??
		((row: T) =>
			`${base}/${encodeURIComponent(id(row))}${query ? `?${query}` : ""}`);
	const listed = `${read}${read.includes("?") ? "&" : "?"}recursion=1`;
	const { data, error, refresh } = useLoad(listed, (signal) =>
		list<T>(listed, signal),
	);
	const nounLabel = t(noun);
	const [creating, setCreating] = useState(false);
	const [deleting, setDeleting] = useState<T>();
	const [openId, setOpenId] = useState<string>();
	const opened = data?.find((row) => id(row) === openId);
	const changed = () => {
		refresh();
		onChange?.();
	};

	if (opened && editor)
		return (
			<div className="space-y-4">
				<div className="flex items-center gap-2">
					<button
						type="button"
						className="icon-button"
						aria-label={t("Back to {value}", { value: label.toLowerCase() })}
						onClick={() => setOpenId(undefined)}
					>
						<Glyph name="back" />
					</button>
					<h3 className="min-w-0 font-medium break-all">{title(opened)}</h3>
				</div>
				{editor(opened, changed)}
			</div>
		);

	const [first, ...others] = columns;
	const forms = (!!form || (creating && !!create)) && (
		<div className="space-y-4">
			{form}
			{creating && create && (
				<InlineForm
					title={t("New {value}", { value: nounLabel.toLowerCase() })}
					submit={t("Create")}
					onClose={() => setCreating(false)}
					onSubmit={async (form) => {
						await post(url, create.body(form));
						changed();
					}}
				>
					{create.fields}
				</InlineForm>
			)}
		</div>
	);
	return (
		<>
			<ListTab
				form={forms}
				label={label}
				rows={data}
				error={error}
				columns={
					editor
						? [
								{
									...first,
									cell: (row) => (
										<button
											type="button"
											className="item-link text-left"
											onClick={() => setOpenId(id(row))}
										>
											{first.cell
												? first.cell(row)
												: (first.value?.(row) ?? t("None"))}
											<Glyph name="open" />
										</button>
									),
								},
								...others,
							]
						: columns
				}
				rowKey={id}
				create={
					create && (
						<AddButton onClick={() => setCreating(true)}>{nounLabel}</AddButton>
					)
				}
				actions={(row) => (
					<div className="flex justify-end">
						{actions?.(row, changed)}
						{removable(row) && (
							<IconAction
								label={t("Delete {row}", { row: title(row) })}
								icon={DeleteIcon}
								danger
								onClick={() => setDeleting(row)}
							/>
						)}
					</div>
				)}
			/>
			{deleting && (
				<ConfirmDialog
					title={t("Delete {deleting}?", { deleting: title(deleting) })}
					submit={t("Delete")}
					onClose={() => setDeleting(undefined)}
					onConfirm={async () => {
						await destroy(address(deleting));
						changed();
					}}
				>
					{warning && <p className="text-muted-foreground">{warning}</p>}
				</ConfirmDialog>
			)}
		</>
	);
}
