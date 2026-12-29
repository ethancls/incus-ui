// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import type { ComponentProps, ReactNode } from "react";
import { useState } from "react";
import { useT } from "@/i18n";
import { message } from "@/instance/api";
import { Dialog } from "@/layout/controls";
import { BusyLabel } from "@/layout/spinner";

export function Field({
	label,
	info,
	children,
}: {
	label: string;
	info?: ReactNode;
	children: ReactNode;
}) {
	const t = useT();
	return (
		<div className="min-w-0">
			<span className="mb-1 flex min-h-5 items-center gap-1.5 text-[13px] text-muted-foreground">
				{t(label)}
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
	const t = useT();
	return (
		<output aria-label={t("Loading")} className="block space-y-4">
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
	const t = useT();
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
						{t("Cancel")}
					</button>
					<button
						type="button"
						disabled={busy}
						aria-busy={busy}
						className={`control disabled:opacity-50 ${danger ? "text-destructive!" : "primary"}`}
						onClick={() => void confirm()}
					>
						<BusyLabel busy={busy}>{t(submit)}</BusyLabel>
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
