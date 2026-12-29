// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useRef } from "react";

export function ConfirmDelete({
	names,
	onConfirm,
	onCancel,
}: {
	names: string[];
	onConfirm(): void;
	onCancel(): void;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		dialog.current?.showModal();
	}, []);
	const title =
		names.length === 1
			? `Delete ${names[0]}?`
			: `Delete ${names.length} items?`;
	return (
		<dialog
			ref={dialog}
			aria-label={title}
			onClose={onCancel}
			// Escape closes this dialog only, not a panel around it.
			onKeyDown={(event) => event.key === "Escape" && event.stopPropagation()}
			className="card m-auto w-[min(24rem,calc(100vw-2rem))] p-5 text-sm text-foreground backdrop:bg-black/30"
		>
			<h2 className="font-medium break-all">{title}</h2>
			{names.length > 1 && (
				<ul className="mt-3 max-h-40 overflow-y-auto text-muted-foreground">
					{names.map((name, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: names repeat across projects and never reorder.
						<li key={index} className="break-all">
							{name}
						</li>
					))}
				</ul>
			)}
			<p className="mt-3 text-muted-foreground">This cannot be undone.</p>
			<div className="mt-5 flex justify-end gap-2">
				<button type="button" className="control" onClick={onCancel}>
					Cancel
				</button>
				<button
					type="button"
					className="control text-destructive!"
					onClick={onConfirm}
				>
					Delete
				</button>
			</div>
		</dialog>
	);
}
