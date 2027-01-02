// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useState } from "react";
import { useT } from "@/i18n";
import { Blocked } from "./blocked";
import { ConfirmDialog } from "./controls";
import { SelectionAction, SelectionBar } from "./selection-bar";
import { notifyFailures } from "./toast";

const words = {
	Delete: [
		"Delete {value}?",
		"Delete {length} items?",
		"Could not delete {name}",
		"Could not delete {length} items",
	],
	Remove: [
		"Remove {value}?",
		"Remove {length} items?",
		"Could not remove {name}",
		"Could not remove {length} items",
	],
	Revoke: [
		"Revoke {value}?",
		"Revoke {length} items?",
		"Could not revoke {name}",
		"Could not revoke {length} items",
	],
} as const;

/** What a shared list needs to show it. */
export type Removal = Omit<ReturnType<typeof useRemoval>, "ask">;

/** Picking rows of a list and deleting them: the same bar, window and refusals everywhere. */
export function useRemoval<T>({
	rows = [],
	rowKey,
	rowLabel = rowKey,
	remove,
	blocked = () => undefined,
	word = "Delete",
	note,
	onDone,
}: {
	/** What can be picked now; a row that leaves the list is no longer picked. */
	rows?: T[];
	rowKey(row: T): string;
	rowLabel?(row: T): string;
	/** Deletes one row; the form holds the choices made in `note`. */
	remove(row: T, form: FormData): Promise<unknown>;
	/** Why a row cannot be deleted, for one that cannot. */
	blocked?(row: T): string | undefined;
	word?: keyof typeof words;
	/** The consequence, when there is more to say than that it is final. */
	note?(rows: T[]): ReactNode;
	onDone(): void;
}) {
	const t = useT();
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	const [asked, setAsked] = useState<T[]>();
	const [busy, setBusy] = useState(false);
	const chosen = rows.filter((row) => selected.has(rowKey(row)));
	const targets = chosen.filter((row) => !blocked(row));
	const reasons = new Set(chosen.map(blocked));
	const refusal =
		chosen.length > 0 && !targets.length
			? reasons.size === 1
				? [...reasons][0]
				: t("None of these can be deleted")
			: undefined;
	const [one, many, failedOne, failedMany] = words[word];
	const names = asked?.map(rowLabel) ?? [];

	const destroy = async (items: T[], form: FormData) => {
		const failures: { name: string; cause: unknown }[] = [];
		setBusy(true);
		// One at a time: Incus may refuse an item that another still uses.
		for (const item of items) {
			try {
				await remove(item, form);
				setSelected((current) => {
					const next = new Set(current);
					next.delete(rowKey(item));
					return next;
				});
			} catch (cause) {
				failures.push({ name: rowLabel(item), cause });
			}
		}
		setBusy(false);
		notifyFailures(failedOne, failedMany, failures);
		onDone();
	};

	return {
		selected,
		onSelect: (next: ReadonlySet<string>) => setSelected(next),
		busy,
		/** Asks before deleting rows that were not picked in the list. */
		ask: (items: T[]) => setAsked(items),
		/** Goes first in a `list-toolbar`. */
		bar: chosen.length > 0 && (
			<SelectionBar
				count={chosen.length}
				onClear={() => setSelected(new Set())}
			>
				{refusal ? (
					<Blocked reason={refusal}>{t(word)}</Blocked>
				) : (
					<SelectionAction
						label={word}
						danger
						disabled={busy}
						busy={busy}
						onClick={() => setAsked(targets)}
					/>
				)}
			</SelectionBar>
		),
		dialog: asked && (
			<ConfirmDialog
				key="confirmation"
				title={
					names.length === 1
						? t(one, { value: names[0] })
						: t(many, { length: names.length })
				}
				submit={t(word)}
				onClose={() => setAsked(undefined)}
				onConfirm={(form) => destroy(asked, form)}
			>
				{names.length > 1 && (
					<ul className="mb-3 max-h-40 overflow-y-auto text-muted-foreground">
						{names.map((name, index) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: names repeat across projects and never reorder.
							<li key={index} className="break-all">
								{name}
							</li>
						))}
					</ul>
				)}
				{note?.(asked) ?? (
					<p className="text-muted-foreground">{t("This cannot be undone.")}</p>
				)}
			</ConfirmDialog>
		),
	};
}
