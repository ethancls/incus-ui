// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import {
	type ComponentType,
	type ReactNode,
	useContext,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { useCan } from "@/auth/rights";
import { useT } from "@/i18n";
import {
	Checkbox,
	ConfirmDialog,
	Drawer,
	DrawerCancel,
	Hint,
	Dialog as Window,
} from "@/layout/controls";
import { StartIcon } from "@/layout/icons";
import { useReadOnly } from "@/layout/read-only";
import { BusyLabel, Spinner } from "@/layout/spinner";
import { notifyFailure } from "@/layout/toast";
import { changeState, message } from "./api.ts";
import { InstanceContext } from "./context.ts";
import { powerFailures } from "./power.ts";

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
	const t = useT();
	const form = useId();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	return (
		<Window
			title={t(title)}
			onClose={() => {
				if (!busy) onClose();
			}}
			keepOnOutsidePress
			footer={
				<>
					<button
						type="button"
						className="control"
						disabled={busy}
						onClick={onClose}
					>
						{t("Cancel")}
					</button>
					<button
						type="submit"
						form={form}
						disabled={busy}
						aria-busy={busy}
						className={`control disabled:opacity-50 ${danger ? "text-destructive!" : "primary"}`}
					>
						<BusyLabel busy={busy}>{t(submit)}</BusyLabel>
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
	const t = useT();
	return (
		<div className="field min-w-0">
			{/* biome-ignore lint/a11y/noLabelWithoutControl: The control is the child. */}
			<label className="block">
				<span className="mb-1 block text-[13px] text-muted-foreground">
					{t(label)}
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
	const t = useT();
	return (
		<Hint text={label}>
			<button
				type="button"
				className={`icon-button pointer-coarse:size-11 ${danger ? "hover:text-destructive!" : ""}`}
				aria-label={t(label)}
				disabled={disabled}
				onClick={onClick}
			>
				<Icon className="size-4" />
			</button>
		</Hint>
	);
}

export const Lines = () => {
	const t = useT();
	return (
		<output aria-label={t("Loading")} className="block space-y-5 py-4">
			<Skeleton className="h-4 w-full" />
			<Skeleton className="h-4 w-4/5" />
			<Skeleton className="h-4 w-3/5" />
		</output>
	);
};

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
	const t = useT();
	const context = useContext(InstanceContext);
	const instance = given ?? context?.instance;
	const refresh = context?.refresh;
	const [busy, setBusy] = useState(false);
	const can = useCan();
	if (!instance || !can("instance.state", instance.project, instance.name))
		return null;
	const frozen = instance.status === "Frozen";
	return (
		<button
			type="button"
			className="control primary disabled:opacity-50"
			disabled={busy}
			aria-busy={busy}
			onClick={async () => {
				if (onStart) {
					onStart();
					return;
				}
				setBusy(true);
				const action = frozen ? "unfreeze" : "start";
				try {
					await changeState(instance, action);
				} catch (cause) {
					notifyFailure(
						t(powerFailures[action][0], { name: instance.name }),
						cause,
					);
				}
				setBusy(false);
				refresh?.();
			}}
		>
			{busy ? (
				<Spinner size="sm" decorative />
			) : (
				<StartIcon className="size-4" />
			)}
			{frozen ? t("Resume") : t("Start")}
		</button>
	);
}

type Prompt = { title: string; body?: ReactNode; submit?: string };

/** Tracks whether a form differs from its opening values. */
function useFormChanged() {
	const [changed, setChanged] = useState(false);
	const initial = useRef<string>(undefined);
	const element = useRef<HTMLFormElement>(null);
	const serialize = () => {
		const form = element.current;
		if (!form) return undefined;
		const unnamed = [
			...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
				"input, textarea",
			),
		]
			.filter(
				(field) =>
					!field.name &&
					!(field instanceof HTMLInputElement && field.type === "file"),
			)
			.map((field) => field.value);
		return JSON.stringify([...new FormData(form), unnamed]);
	};
	// biome-ignore lint/correctness/useExhaustiveDependencies: reading the opening values once is the point.
	useEffect(() => {
		initial.current = serialize();
	}, []);
	// Selects and checkboxes write their hidden input after the event.
	const compare = () => {
		const opening = initial.current;
		const update = () => setChanged(serialize() !== opening);
		if (typeof requestAnimationFrame === "function")
			requestAnimationFrame(update);
		else setTimeout(update, 0);
	};
	return { element, compare, changed };
}

/** A short form in a right drawer, with its guard, optional confirmation and Incus's own message. */
export function DrawerForm({
	title,
	submit,
	danger = false,
	whenChanged = false,
	dirty,
	changed,
	submitDisabled = false,
	confirm,
	onSubmit,
	onClose,
	children,
}: {
	title: string;
	/** Omit with no `onSubmit` for a drawer that only shows fields, such as port forwarding. */
	submit?: string;
	danger?: boolean;
	/** Shows the submit button only while the form differs from its opening values. */
	whenChanged?: boolean;
	/** Shows the submit button; by default when the form changed, or always without `whenChanged`. */
	dirty?: boolean;
	/** Whether the guard arms; explicit for controlled fields. */
	changed?: boolean;
	submitDisabled?: boolean;
	confirm?(data: FormData): Prompt | undefined;
	onSubmit?(data: FormData): Promise<unknown> | unknown;
	onClose(): void;
	children?: ReactNode;
}) {
	const t = useT();
	const form = useId();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const [asked, setAsked] = useState<Prompt & { data: FormData }>();
	const tracker = useFormChanged();
	const changedState = changed ?? tracker.changed;
	const readOnly = useReadOnly();
	const showSubmit =
		!readOnly && (dirty ?? (whenChanged ? tracker.changed : true));
	const persist = async (data: FormData) => {
		if (!onSubmit) return;
		setBusy(true);
		setError(undefined);
		try {
			await onSubmit(data);
		} catch (cause) {
			const reason = message(cause);
			setError(reason);
			setBusy(false);
			throw new Error(reason);
		}
	};
	return (
		<Drawer
			title={title}
			open
			onClose={() => {
				if (!busy) onClose();
			}}
			dirty={changedState}
			onSave={
				danger || !onSubmit || !showSubmit || submitDisabled
					? undefined
					: async () => {
							if (!tracker.element.current) return false;
							await persist(new FormData(tracker.element.current));
						}
			}
		>
			<form
				id={form}
				ref={tracker.element}
				onClick={tracker.compare}
				onChange={tracker.compare}
				onInput={tracker.compare}
				onKeyUp={tracker.compare}
				className="flex min-h-full flex-col gap-4 text-sm"
				onSubmit={async (event) => {
					event.preventDefault();
					const data = new FormData(event.currentTarget);
					const prompt = confirm?.(data);
					if (prompt) {
						setAsked({ ...prompt, data });
						return;
					}
					try {
						await persist(data);
						onClose();
					} catch {
						// The message stays beside the form and in the leave prompt.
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
					<DrawerCancel disabled={busy} />
					{showSubmit && submit && onSubmit && (
						<button
							type="submit"
							disabled={busy || submitDisabled}
							aria-busy={busy}
							className={`control disabled:opacity-50 ${danger ? "text-destructive!" : "primary"}`}
						>
							<BusyLabel busy={busy}>{submit}</BusyLabel>
						</button>
					)}
				</div>
			</form>
			{asked && (
				<ConfirmDialog
					title={asked.title}
					submit={asked.submit ?? t("Confirm")}
					onClose={() => setAsked(undefined)}
					onConfirm={async () => {
						await persist(asked.data);
						onClose();
					}}
				>
					{asked.body}
				</ConfirmDialog>
			)}
		</Drawer>
	);
}
