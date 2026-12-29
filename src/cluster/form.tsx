// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useId, useRef, useState } from "react";
import { message } from "@/instance/api";
import { Dialog } from "@/layout/controls";
import { UploadIcon } from "@/layout/icons";

/** A form in a window that stays open with Incus's own message when Incus refuses. */
export function FormDialog({
	title,
	submit,
	danger = false,
	size,
	whenChanged = false,
	onSubmit,
	onClose,
	children,
}: {
	title: string;
	submit: string;
	danger?: boolean;
	size?: "small" | "medium" | "large";
	/** Offers the submit button only once a value differs from the opening one. */
	whenChanged?: boolean;
	onSubmit(data: FormData): Promise<unknown>;
	onClose(): void;
	children?: ReactNode;
}) {
	const form = useId();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const [changed, setChanged] = useState(false);
	const initial = useRef<string>(undefined);
	const element = useRef<HTMLFormElement>(null);
	const serialize = () =>
		element.current
			? JSON.stringify([...new FormData(element.current)])
			: undefined;
	// Selects and checkboxes write their hidden input after the event.
	const compare = () => {
		initial.current ??= serialize();
		requestAnimationFrame(() => setChanged(serialize() !== initial.current));
	};
	return (
		<Dialog
			title={title}
			size={size}
			keepOnOutsidePress
			onClose={onClose}
			footer={
				<>
					<button type="button" className="control" onClick={onClose}>
						Cancel
					</button>
					{(!whenChanged || changed) && (
						<button
							type="submit"
							form={form}
							disabled={busy}
							className={`control disabled:opacity-50 ${danger ? "text-destructive!" : "primary"}`}
						>
							<span className={busy ? "animate-pulse" : ""}>{submit}</span>
						</button>
					)}
				</>
			}
		>
			<form
				id={form}
				ref={element}
				onPointerDownCapture={() => {
					initial.current ??= serialize();
				}}
				onKeyDownCapture={() => {
					initial.current ??= serialize();
				}}
				onClick={compare}
				onInput={compare}
				onKeyUp={compare}
				className="space-y-4 text-sm"
				onSubmit={async (event) => {
					event.preventDefault();
					setBusy(true);
					setError(undefined);
					try {
						await onSubmit(new FormData(event.currentTarget));
						onClose();
					} catch (cause) {
						setError(message(cause));
						setBusy(false);
					}
				}}
			>
				{children}
				{error && (
					<p role="alert" className="break-words text-destructive">
						{error}
					</p>
				)}
			</form>
		</Dialog>
	);
}

/** A visible label above one control, which carries its own accessible name. */
export function Labelled({
	label,
	info,
	children,
}: {
	label: string;
	info?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="min-w-0">
			<span className="mb-1 flex items-center gap-1 text-[13px] text-muted-foreground">
				{label}
				{info}
			</span>
			{children}
		</div>
	);
}

/** A drop area that stands in for the browser's file control. */
export function DropFile({ name, label }: { name: string; label: string }) {
	const [file, setFile] = useState<string>();
	return (
		<Labelled label={label}>
			<label className="relative flex h-16 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-3 text-muted-foreground transition-colors hover:bg-(--hover) hover:text-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring/60">
				<UploadIcon className="size-4 shrink-0" />
				<span className="truncate">{file ?? "Drop a file or browse"}</span>
				<input
					type="file"
					name={name}
					required
					aria-label={label}
					className="absolute inset-0 cursor-pointer opacity-0"
					onChange={(event) => setFile(event.target.files?.[0]?.name)}
				/>
			</label>
		</Labelled>
	);
}
