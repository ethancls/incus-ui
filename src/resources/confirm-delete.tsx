// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useT } from "@/i18n";
import { Dialog } from "@/layout/controls";

export function ConfirmDelete({
	names,
	onConfirm,
	onCancel,
}: {
	names: string[];
	onConfirm(): void;
	onCancel(): void;
}) {
	const t = useT();
	const title =
		names.length === 1
			? t("Delete {value}?", { value: names[0] })
			: t("Delete {length} items?", { length: names.length });
	return (
		<Dialog
			title={title}
			onClose={onCancel}
			footer={
				<>
					<button type="button" className="control" onClick={onCancel}>
						{t("Cancel")}
					</button>
					<button
						type="button"
						className="control text-destructive!"
						onClick={onConfirm}
					>
						{t("Delete")}
					</button>
				</>
			}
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
			<p className="text-muted-foreground">{t("This cannot be undone.")}</p>
		</Dialog>
	);
}
