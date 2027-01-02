// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ComponentType, ReactNode } from "react";
import { useT } from "@/i18n";
import { Hint } from "./controls";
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
		<div
			data-keep-clear
			className="selection-bar enter flex items-center gap-2 text-sm max-md:flex-wrap"
		>
			<span className="mr-1 pl-3 whitespace-nowrap tabular-nums">
				{t("{count} selected", { count })}
			</span>
			<div className="flex items-center gap-2 max-md:order-1 max-md:w-full">
				{children}
			</div>
			<button
				type="button"
				onClick={onClear}
				className="control max-md:ml-auto"
			>
				{t("Clear")}
			</button>
		</div>
	);
}

/** One action of the selection bar, with the same form everywhere. Short of room, only its icon stays. */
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
	const folds = !!Icon && !danger;
	const button = (
		<button
			type="button"
			disabled={disabled || busy}
			aria-busy={busy}
			aria-label={t(label)}
			onClick={onClick}
			className={`control ${danger ? "text-destructive!" : ""}`}
		>
			{Icon && (
				<Icon className={`size-4 ${danger ? "" : "text-muted-foreground"}`} />
			)}
			<span className={folds ? "selection-label" : undefined}>
				<BusyLabel busy={busy}>{t(label)}</BusyLabel>
			</span>
		</button>
	);
	return folds ? <Hint text={label}>{button}</Hint> : button;
}
