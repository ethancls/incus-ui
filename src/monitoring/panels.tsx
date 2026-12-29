// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from "react";
import { useState } from "react";
import { RefreshIcon } from "@/layout/icons";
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

export function StatusDot({ status }: { status: string }) {
	return (
		<span
			aria-hidden="true"
			className={`size-1.5 shrink-0 rounded-full ${
				status === "Running"
					? "bg-(--positive)"
					: status === "Error"
						? "bg-destructive"
						: "bg-(--faint)"
			}`}
		/>
	);
}

export function Empty({ children }: { children: ReactNode }) {
	return (
		<p className="grid min-h-40 place-items-center p-6 text-center text-sm text-muted-foreground">
			{children}
		</p>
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
