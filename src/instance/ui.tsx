// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import {
	type ComponentType,
	type ReactNode,
	useContext,
	useId,
	useState,
} from "react";
import { Checkbox, Drawer, Hint, Dialog as Window } from "@/layout/controls";
import { StartIcon } from "@/layout/icons";
import { changeState, message } from "./api.ts";
import { InstanceContext } from "./context.ts";

/** A form in a window that stays open with Incus's own message when Incus refuses. */
export function Dialog({
	title,
	submit,
	danger = false,
	onSubmit,
	onClose,
	children,
}: {
	title: string;
	submit: string;
	danger?: boolean;
	onSubmit(data: FormData): Promise<unknown>;
	onClose(): void;
	children?: ReactNode;
}) {
	const form = useId();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	return (
		<Window
			title={title}
			onClose={onClose}
			keepOnOutsidePress
			footer={
				<>
					<button type="button" className="control" onClick={onClose}>
						Cancel
					</button>
					<button
						type="submit"
						form={form}
						disabled={busy}
						className={`control disabled:opacity-50 ${danger ? "text-destructive!" : "primary"}`}
					>
						{busy ? <span className="animate-pulse">{submit}</span> : submit}
					</button>
				</>
			}
		>
			<form
				id={form}
				className="space-y-3 text-sm"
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
		</Window>
	);
}

export function Field({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<div className="min-w-0">
			{/* biome-ignore lint/a11y/noLabelWithoutControl: The control is the child. */}
			<label className="block">
				<span className="mb-1 block text-[13px] text-muted-foreground">
					{label}
				</span>
				{children}
			</label>
		</div>
	);
}

export function IconAction({
	label,
	icon: Icon,
	danger,
	disabled,
	onClick,
}: {
	label: string;
	icon: ComponentType<{ className?: string }>;
	danger?: boolean;
	disabled?: boolean;
	onClick(): void;
}) {
	return (
		<Hint text={label}>
			<button
				type="button"
				className={`icon-button pointer-coarse:size-11 ${danger ? "hover:text-destructive!" : ""}`}
				aria-label={label}
				disabled={disabled}
				onClick={onClick}
			>
				<Icon className="size-4" />
			</button>
		</Hint>
	);
}

export const Lines = () => (
	<output aria-label="Loading" className="block space-y-5 py-4">
		<Skeleton className="h-4 w-full" />
		<Skeleton className="h-4 w-4/5" />
		<Skeleton className="h-4 w-3/5" />
	</output>
);

export function Failure({ children }: { children: ReactNode }) {
	return (
		<p role="alert" className="rounded-xl border px-4 py-3 text-sm break-words">
			{children}
		</p>
	);
}

export const Check = (props: {
	name: string;
	label: string;
	defaultChecked?: boolean;
}) => <Checkbox {...props} />;

/** Starts or resumes the instance from an empty tab or a list drawer. */
export function StartButton({
	instance: given,
	onStart,
}: {
	instance?: { project: string; name: string; status: string };
	onStart?(): void;
} = {}) {
	const context = useContext(InstanceContext);
	const instance = given ?? context?.instance;
	const refresh = context?.refresh;
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	if (!instance) return null;
	const frozen = instance.status === "Frozen";
	return (
		<>
			<button
				type="button"
				className="control primary disabled:opacity-50"
				disabled={busy}
				onClick={async () => {
					if (onStart) {
						onStart();
						return;
					}
					setBusy(true);
					setError(undefined);
					try {
						await changeState(instance, frozen ? "unfreeze" : "start");
					} catch (cause) {
						setError(message(cause));
					}
					setBusy(false);
					refresh?.();
				}}
			>
				<StartIcon className="size-4" />
				<span className={busy ? "animate-pulse" : ""}>
					{frozen ? "Resume" : "Start"}
				</span>
			</button>
			{error && <p role="alert">{error}</p>}
		</>
	);
}

/** A short form in a right drawer; the submit button shows only once something changed. */
export function DrawerForm({
	title,
	submit,
	danger = false,
	dirty = true,
	onSubmit,
	onClose,
	children,
}: {
	title: string;
	submit: string;
	danger?: boolean;
	dirty?: boolean;
	onSubmit(): Promise<unknown>;
	onClose(): void;
	children?: ReactNode;
}) {
	const form = useId();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	return (
		<Drawer title={title} open onClose={onClose}>
			<form
				id={form}
				className="flex min-h-full flex-col gap-4 text-sm"
				onSubmit={async (event) => {
					event.preventDefault();
					setBusy(true);
					setError(undefined);
					try {
						await onSubmit();
						onClose();
					} catch (cause) {
						setError(message(cause));
						setBusy(false);
					}
				}}
			>
				<div className="space-y-3">
					{children}
					{error && (
						<p role="alert" className="break-words text-destructive">
							{error}
						</p>
					)}
				</div>
				<div className="sticky bottom-0 mt-auto flex justify-end gap-2 bg-popover pt-2">
					<button type="button" className="control" onClick={onClose}>
						Cancel
					</button>
					{dirty && (
						<button
							type="submit"
							disabled={busy}
							className={`control disabled:opacity-50 ${danger ? "text-destructive!" : "primary"}`}
						>
							<span className={busy ? "animate-pulse" : ""}>{submit}</span>
						</button>
					)}
				</div>
			</form>
		</Drawer>
	);
}
