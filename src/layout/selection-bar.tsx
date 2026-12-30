// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ComponentType, ReactNode } from "react";
import { useT } from "@/i18n";
import { BusyLabel } from "./spinner";

/** The bar above a list, or at the bottom of a phone, shared by every page where rows can be picked. */
export function SelectionBar({
	count,
	onClear,
	children,
}: {
	count: number;
	onClear(): void;
	children: ReactNode;
}) {
	const t = useT();
	return (
		<div className="selection-bar enter flex flex-wrap items-center gap-1 text-sm">
			<span className="mr-2 pl-3 tabular-nums">
				{t("{count} selected", { count })}
			</span>
			<div className="flex flex-wrap items-center gap-1 max-md:order-1 max-md:w-full">
				{children}
			</div>
			<button
				type="button"
				onClick={onClear}
				className="row h-9 px-3 text-muted-foreground pointer-coarse:h-11 max-md:ml-auto"
			>
				{t("Clear")}
			</button>
		</div>
	);
}

/** One action of the selection bar, with the same form everywhere. */
export function SelectionAction({
	label,
	icon: Icon,
	danger = false,
	disabled,
	busy = false,
	onClick,
}: {
	label: string;
	icon?: ComponentType<{ className?: string }>;
	danger?: boolean;
	disabled?: boolean;
	busy?: boolean;
	onClick(): void;
}) {
	const t = useT();
	return (
		<button
			type="button"
			disabled={disabled || busy}
			aria-busy={busy}
			onClick={onClick}
			className={`row inline-flex h-9 items-center gap-2 px-3 pointer-coarse:h-11 disabled:opacity-40 ${danger ? "text-destructive" : ""}`}
		>
			{Icon && <Icon className={`size-4 ${danger ? "" : "text-primary"}`} />}
			<BusyLabel busy={busy}>{t(label)}</BusyLabel>
		</button>
	);
}
