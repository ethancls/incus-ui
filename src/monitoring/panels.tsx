// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	type ComponentType,
	type ReactNode,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { statusLabel, useT } from "@/i18n";
import {
	EmptyIcon,
	ErrorIcon,
	FreezeIcon,
	RefreshIcon,
	StartIcon,
	StopIcon,
} from "@/layout/icons";
import { clearReadError, reportReadError } from "@/layout/read-errors";
import { ShortcutButton } from "@/layout/shortcut";

/** Every press turns the icon once; the values below update when Incus answers. */
export function RefreshButton({ onRefresh }: { onRefresh(): void }) {
	const t = useT();
	const [turns, setTurns] = useState(0);
	return (
		<ShortcutButton
			label={t("Refresh")}
			shortcut="r"
			className="max-sm:hidden"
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
	Running: "text-(--positive-status)",
	Online: "text-(--positive-status)",
	Success: "text-(--positive-status)",
	Created: "text-(--positive-status)",
	Errored: "text-destructive",
	Unavailable: "text-destructive",
	Frozen: "text-(--series-2-status)",
	Error: "text-destructive",
	Failure: "text-destructive",
	Offline: "text-destructive",
};

/** The colour a state gives to its word or icon. */
export const statusTone = (status: string) =>
	tones[status] ?? "text-muted-foreground";

const stateIcons: Record<string, typeof StartIcon> = {
	Running: StartIcon,
	Stopped: StopIcon,
	Frozen: FreezeIcon,
	Error: ErrorIcon,
};

/** A state said in words and colour. While it changes, the word breathes. */
export function Status({
	status,
	busy = false,
	pill = false,
	children,
}: {
	status: string;
	busy?: boolean;
	/** Set on its own colour with an icon, where it is read from afar. */
	pill?: boolean;
	/** Words to show instead of the state itself. */
	children?: ReactNode;
}) {
	useT();
	const Icon = pill ? stateIcons[status] : undefined;
	return (
		<span
			aria-live="polite"
			className={`${pill ? "status-pill " : ""}transition-colors duration-300 ${busy ? "animate-pulse text-muted-foreground motion-reduce:animate-none" : statusTone(status)}`}
		>
			{Icon && <Icon className="size-4 shrink-0" />}
			{typeof children === "string"
				? statusLabel(children)
				: (children ?? statusLabel(status))}
		</span>
	);
}

/** A short trait beside a name. */
export const Tag = ({ children }: { children: ReactNode }) => (
	<span className="rounded-full bg-muted px-2 py-0.5 text-xs whitespace-nowrap text-muted-foreground">
		{children}
	</span>
);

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
			<Icon className="size-8 text-(--faint-text)" />
			<p>{children}</p>
			{action}
		</div>
	);
}

/** Stands where a page would be when its first read failed; the toast says why. */
function Unreadable({
	onRetry,
	children,
}: {
	onRetry(): void;
	children: ReactNode;
}) {
	const t = useT();
	return (
		<Empty
			icon={ErrorIcon}
			action={
				<button type="button" className="control" onClick={onRetry}>
					{t("Try again")}
				</button>
			}
		>
			{children}
		</Empty>
	);
}

/** Tells a failed read to the connection toast, and stands in for a page that has nothing to show. */
export function LoadError({
	message,
	stale,
	quiet = stale,
	onRetry,
	children,
}: {
	message: string;
	/** Something read earlier is still on the page. */
	stale: boolean;
	/** The page already says it has nothing to show. */
	quiet?: boolean;
	onRetry(): void;
	/** What could not be read, when the page holds more than that. */
	children?: ReactNode;
}) {
	const t = useT();
	const id = useId();
	const retry = useRef(onRetry);
	useEffect(() => {
		retry.current = onRetry;
	});
	useEffect(() => {
		reportReadError({
			id,
			message,
			stale,
			retry: () => retry.current(),
		});
		return () => clearReadError(id);
	}, [id, message, stale]);
	return quiet ? null : (
		<div className="unreadable">
			<Unreadable onRetry={onRetry}>
				{children ?? t("This page could not be read.")}
			</Unreadable>
		</div>
	);
}
