// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import type { ComponentProps, ReactNode } from "react";
import { useState } from "react";
import { message } from "@/instance/api";
import { Dialog } from "@/layout/controls";

export function Field({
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
			<span className="mb-1 flex min-h-5 items-center gap-1.5 text-[13px] text-muted-foreground">
				{label}
				{info}
			</span>
			{children}
		</div>
	);
}

export function Input({ className = "", ...props }: ComponentProps<"input">) {
	return (
		<input
			autoComplete="off"
			spellCheck={false}
			{...props}
			className={`field-input ${className}`}
		/>
	);
}

export function TextArea(props: ComponentProps<"textarea">) {
	const { className = "", ...rest } = props;
	return (
		<textarea
			spellCheck={false}
			rows={1}
			{...rest}
			className={`field-input font-mono ${className}`}
		/>
	);
}

export function SkeletonLines() {
	return (
		<output aria-label="Loading" className="block space-y-4">
			<Skeleton className="h-9 w-full" />
			<Skeleton className="h-9 w-full" />
			<Skeleton className="h-5 w-40" />
		</output>
	);
}

export function ConfirmDialog({
	title,
	submit,
	danger = true,
	onClose,
	onConfirm,
	children,
}: {
	title: string;
	submit: string;
	danger?: boolean;
	onClose(): void;
	onConfirm(): Promise<void>;
	children?: ReactNode;
}) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const confirm = async () => {
		setBusy(true);
		setError(undefined);
		try {
			await onConfirm();
			onClose();
		} catch (cause) {
			setError(message(cause));
			setBusy(false);
		}
	};
	return (
		<Dialog
			title={title}
			keepOnOutsidePress
			onClose={onClose}
			footer={
				<>
					<button type="button" className="control" onClick={onClose}>
						Cancel
					</button>
					<button
						type="button"
						disabled={busy}
						className={`control disabled:opacity-50 ${danger ? "text-destructive!" : "primary"}`}
						onClick={() => void confirm()}
					>
						<span className={busy ? "animate-pulse" : ""}>{submit}</span>
					</button>
				</>
			}
		>
			<div className="space-y-3 text-sm">
				{children}
				{error && (
					<p role="alert" className="break-words text-destructive">
						{error}
					</p>
				)}
			</div>
		</Dialog>
	);
}
