// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	type FormEvent,
	type ReactNode,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { message } from "@/instance/api";
import { Dialog, Drawer } from "@/layout/controls";
import { UploadIcon } from "@/layout/icons";

function useSubmit(
	onSubmit: (data: FormData) => Promise<unknown>,
	onClose: () => void,
) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const submit = async (event: FormEvent<HTMLFormElement>) => {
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
	};
	return { busy, error, submit };
}

/** Tracks whether a form differs from its opening values. */
function useChanged(whenChanged: boolean) {
	const [changed, setChanged] = useState(false);
	const initial = useRef<string>(undefined);
	const element = useRef<HTMLFormElement>(null);
	const serialize = () =>
		element.current
			? JSON.stringify([...new FormData(element.current)])
			: undefined;
	// biome-ignore lint/correctness/useExhaustiveDependencies: reading the opening values once is the point.
	useEffect(() => {
		initial.current = serialize();
	}, []);
	// Selects and checkboxes write their hidden input after the event.
	const compare = () => {
		const opening = initial.current;
		requestAnimationFrame(() => setChanged(serialize() !== opening));
	};
	const show = !whenChanged || changed;
	return { element, compare, show };
}

type FormProps = {
	title: string;
	submit: string;
	danger?: boolean;
	whenChanged?: boolean;
	onSubmit(data: FormData): Promise<unknown>;
	onClose(): void;
	children?: ReactNode;
};

/** A form in the right drawer, with Incus's own message when it refuses. */
export function DrawerForm({
	title,
	submit,
	danger = false,
	whenChanged = false,
	onSubmit,
	onClose,
	children,
}: FormProps) {
	const form = useId();
	const { busy, error, submit: send } = useSubmit(onSubmit, onClose);
	const { element, compare, show } = useChanged(whenChanged);
	return (
		<Drawer title={title} open onClose={onClose}>
			<div className="[--surface:var(--popover)]">
				<form
					id={form}
					ref={element}
					onClick={compare}
					onInput={compare}
					onKeyUp={compare}
					onSubmit={send}
					className="space-y-4 text-sm"
				>
					{children}
					{error && (
						<p role="alert" className="break-words text-destructive">
							{error}
						</p>
					)}
					<div className="sticky -bottom-6 flex justify-end gap-2 bg-(--surface) py-3">
						<button type="button" className="control" onClick={onClose}>
							Cancel
						</button>
						{show && (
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
			</div>
		</Drawer>
	);
}

/** A short confirmation in a window. */
export function Confirm({
	title,
	submit,
	danger = false,
	onSubmit,
	onClose,
	children,
}: FormProps) {
	const form = useId();
	const { busy, error, submit: send } = useSubmit(onSubmit, onClose);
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
						type="submit"
						form={form}
						disabled={busy}
						className={`control disabled:opacity-50 ${danger ? "text-destructive!" : "primary"}`}
					>
						<span className={busy ? "animate-pulse" : ""}>{submit}</span>
					</button>
				</>
			}
		>
			<form id={form} onSubmit={send} className="space-y-4 text-sm">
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
