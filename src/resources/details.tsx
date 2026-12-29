// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
	Skeleton,
} from "@hyecompany/vem-ui";
import type { ReactNode } from "react";

export type Field = [label: string, value: ReactNode];

/** Configuration keys and values as fields. */
export const configFields = (
	config: Record<string, string> | null | undefined,
): Field[] => Object.entries(config ?? {});

export function DetailsPanel({
	open,
	title,
	fields,
	usedBy,
	loading,
	missing = "Not found in this project",
	onClose,
	body,
	children,
}: {
	open: boolean;
	title: string;
	fields?: Field[];
	usedBy?: string[] | null;
	loading: boolean;
	missing?: string;
	onClose(): void;
	/** Replaces the fields and makes the panel wider. */
	body?: ReactNode;
	children?: ReactNode;
}) {
	return (
		<Sheet open={open} onOpenChange={(next) => !next && onClose()}>
			<SheetContent
				side="right"
				className={
					body
						? "data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
						: undefined
				}
			>
				<SheetHeader>
					<SheetTitle className="break-all pr-8">{title}</SheetTitle>
				</SheetHeader>
				<div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 pb-4 text-sm">
					{loading ? (
						["w-32", "w-48", "w-24", "w-40"].map((width) => (
							<Skeleton key={width} className={`h-3.5 ${width}`} />
						))
					) : body ? (
						body
					) : fields ? (
						<dl className="space-y-4">
							{fields.map(([label, value]) => (
								<div key={label}>
									<dt className="text-[13px] break-all text-muted-foreground">
										{label}
									</dt>
									<dd className="mt-1 break-all">{value || "–"}</dd>
								</div>
							))}
						</dl>
					) : (
						<p className="text-muted-foreground">{missing}</p>
					)}
					{!!usedBy?.length && (
						<div>
							<h2 className="text-[13px] text-muted-foreground">Used by</h2>
							<ul className="mt-1 space-y-1">
								{usedBy.map((path) => (
									<li key={path} className="break-all">
										{path.replace("/1.0/", "")}
									</li>
								))}
							</ul>
						</div>
					)}
					{children}
				</div>
			</SheetContent>
		</Sheet>
	);
}
