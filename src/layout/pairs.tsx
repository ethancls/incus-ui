// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from "react";

/** Groups side by side where their own room allows it, in a page as in a drawer. */
export const Groups = ({ children }: { children: ReactNode }) => (
	<div className="@container">
		<div className="grid gap-8 @3xl:grid-cols-2">{children}</div>
	</div>
);

/** Label and value pairs under a heading, striped. */
export function Group({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<section aria-label={title} className="min-w-0">
			<h2 className="mb-2 text-sm font-medium">{title}</h2>
			<dl className="striped -mx-1.5 text-sm sm:-mx-3">{children}</dl>
		</section>
	);
}

export const Row = ({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) => (
	<div className="flex min-h-10 items-center justify-between gap-4 rounded-lg px-1.5 py-2 sm:px-3">
		<dt className="shrink-0 text-muted-foreground">{label}</dt>
		{/* A link or a copy button reaches into the padding, so every row has one height. */}
		<dd className="min-w-0 text-right wrap-anywhere tabular-nums [&_:is(.copy,.item-link)]:-my-2">
			{children}
		</dd>
	</div>
);
