// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ComponentType, type ReactNode, useState } from "react";
import { EmptyIcon, RefreshIcon } from "@/layout/icons";
import { ShortcutButton } from "@/layout/shortcut";

/** Every press turns the icon once; the values below update when Incus answers. */
export function RefreshButton({ onRefresh }: { onRefresh(): void }) {
	const [turns, setTurns] = useState(0);
	return (
		<ShortcutButton
			label="Refresh"
			shortcut="r"
			onPress={() => {
				setTurns(turns + 1);
				onRefresh();
			}}
		>
			<RefreshIcon
				className="size-[18px] transition-transform duration-500 ease-(--ease) motion-reduce:transition-none"
				style={{ transform: `rotate(${turns * -360}deg)` }}
			/>
		</ShortcutButton>
	);
}

const tones: Record<string, string> = {
	Running: "text-(--positive-text)",
	Online: "text-(--positive-text)",
	Success: "text-(--positive-text)",
	Frozen: "text-(--series-2)",
	Error: "text-destructive",
	Failure: "text-destructive",
	Offline: "text-destructive",
};

/** The colour a state gives to its word or icon. */
export const statusTone = (status: string) =>
	tones[status] ?? "text-muted-foreground";

/** A state said in words and colour. While it changes, the word breathes. */
export function Status({
	status,
	busy = false,
	children,
}: {
	status: string;
	busy?: boolean;
	/** Words to show instead of the state itself. */
	children?: ReactNode;
}) {
	return (
		<span
			aria-live="polite"
			className={`transition-colors duration-300 ${busy ? "animate-pulse text-muted-foreground motion-reduce:animate-none" : statusTone(status)}`}
		>
			{children ?? status}
		</span>
	);
}

/** Says that a place is empty, the same way everywhere. */
export function Empty({
	icon: Icon = EmptyIcon,
	action,
	children,
}: {
	icon?: ComponentType<{ className?: string }>;
	/** What to do about it, such as a button that creates the first item. */
	action?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="grid min-h-56 place-content-center justify-items-center gap-3 p-6 text-center text-sm text-muted-foreground">
			<Icon className="size-8 text-(--faint)" />
			<p>{children}</p>
			{action}
		</div>
	);
}

export function LoadError({
	message,
	stale,
	onRetry,
}: {
	message: string;
	stale: boolean;
	onRetry(): void;
}) {
	return (
		<div
			role="alert"
			className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
		>
			<p>
				{stale ? "Incus stopped responding" : "Incus could not be read"}
				<span className="ml-2 text-muted-foreground">{message}</span>
			</p>
			<button type="button" onClick={onRetry} className="control">
				Try again
			</button>
		</div>
	);
}
