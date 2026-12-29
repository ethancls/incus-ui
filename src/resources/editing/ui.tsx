// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { type ComponentType, type ReactNode, useRef, useState } from "react";
import { formatDate, message } from "@/instance/api";
import { Hint, Select } from "@/layout/controls";
import { type Column, DataTable } from "@/layout/data-table";
import { UnsavedGuard } from "@/layout/unsaved";
import { Empty } from "@/monitoring/panels";

/** A short form opened in place, which stays with Incus's own message when Incus refuses. */
export function InlineForm({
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
	const form = useRef<HTMLFormElement>(null);
	const initial = useRef<string | undefined>(undefined);
	const [dirty, setDirty] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const serial = (data: FormData) =>
		[...data.entries()]
			.map(([key, value]) => `${key}=${String(value)}`)
			.join("\n");
	const check = () => {
		if (!form.current || initial.current === undefined) return;
		setDirty(serial(new FormData(form.current)) !== initial.current);
	};
	const send = async (data: FormData): Promise<boolean> => {
		setBusy(true);
		setError(undefined);
		try {
			await onSubmit(data);
			onClose();
			return true;
		} catch (cause) {
			setError(message(cause));
			setBusy(false);
			return false;
		}
	};
	return (
		<form
			aria-label={title}
			className="w-full basis-full space-y-3 rounded-xl border p-4"
			ref={(node) => {
				if (!node) return;
				form.current = node;
				if (initial.current === undefined)
					initial.current = serial(new FormData(node));
				if (node.contains(document.activeElement)) return;
				node.querySelector<HTMLElement>("input, button")?.focus();
				node.scrollIntoView({ block: "nearest" });
			}}
			// Escape leaves this form, not the drawer around it.
			onKeyDown={(event) => {
				if (event.key !== "Escape") return;
				event.stopPropagation();
				onClose();
			}}
			onInput={check}
			onChange={check}
			onSubmit={(event) => {
				event.preventDefault();
				event.stopPropagation();
				void send(new FormData(event.currentTarget));
			}}
		>
			<h4 className="font-medium break-words">{title}</h4>
			{children}
			{error && (
				<p role="alert" className="break-words text-destructive">
					{error}
				</p>
			)}
			<div className="flex justify-end gap-2">
				<button type="button" className="control" onClick={onClose}>
					Cancel
				</button>
				<button
					type="submit"
					disabled={busy}
					className={`control disabled:opacity-50 ${danger ? "text-destructive!" : "primary"}`}
				>
					<span className={busy ? "animate-pulse" : ""}>{submit}</span>
				</button>
			</div>
			<UnsavedGuard
				dirty={dirty}
				onSave={() => (form.current ? send(new FormData(form.current)) : false)}
			/>
		</form>
	);
}

/** Deleting asks once more, where the button is. */
export function ConfirmButton({
	label,
	busy,
	onConfirm,
}: {
	label: string;
	busy?: boolean;
	onConfirm(): void;
}) {
	const [asked, setAsked] = useState(false);
	return asked ? (
		<div className="flex items-center gap-2">
			<button type="button" className="control" onClick={() => setAsked(false)}>
				Cancel
			</button>
			<button
				type="button"
				disabled={busy}
				className="control text-destructive! disabled:opacity-50"
				onClick={() => {
					setAsked(false);
					onConfirm();
				}}
			>
				Confirm {label.toLowerCase()}
			</button>
		</div>
	) : (
		<button
			type="button"
			disabled={busy}
			className="control text-destructive! disabled:opacity-50"
			onClick={() => setAsked(true)}
		>
			{label}
		</button>
	);
}

export const Label = ({ children }: { children: ReactNode }) => (
	<span className="mb-1 block text-[13px] text-muted-foreground">
		{children}
	</span>
);

export function Field({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: the control is the child.
		<label className="block min-w-0">
			<Label>{label}</Label>
			{children}
		</label>
	);
}

/** Plain names as options; an empty value reads as `empty`. */
export const options = (values: readonly string[], empty = "Any") =>
	values.map((value) => ({ value, label: value || empty }));

/** A select under its visible label. */
export function Choice({
	label,
	values,
	...props
}: {
	label: string;
	values: readonly string[] | readonly { value: string; label: string }[];
	name?: string;
	value?: string;
	defaultValue?: string;
	onChange?(value: string): void;
}) {
	return (
		<div className="min-w-0">
			<Label>{label}</Label>
			<Select
				{...props}
				label={label}
				options={values.map((value) =>
					typeof value === "string" ? { value, label: value || "Any" } : value,
				)}
			/>
		</div>
	);
}

const DAY = 86_400_000;
const NEVER = "0001-01-01T00:00:00Z";
const lifetimes = [
	["1 day", DAY],
	["1 week", 7 * DAY],
	["1 month", 30 * DAY],
	["3 months", 91 * DAY],
	["1 year", 365 * DAY],
] as const;

/** Incus writes year 1 or 1970 for a date that was never set. */
const dated = (value: string | undefined) =>
	value && value > "1971" ? value : "";

const toDate = (chosen: string) => {
	const lifetime = lifetimes.find(([label]) => label === chosen);
	if (lifetime) return new Date(Date.now() + lifetime[1]).toISOString();
	return chosen || NEVER;
};

export const expiresAt = (form: FormData) =>
	toDate(String(form.get("expires") ?? ""));

/** Never, a lifetime from now, or the date already set. */
export function Expiry({
	value,
	onChange,
}: {
	value?: string;
	onChange?(date: string): void;
}) {
	const [current] = useState(dated(value));
	const [chosen, setChosen] = useState(current);
	return (
		<Choice
			label="Expires"
			name="expires"
			value={chosen}
			onChange={(next) => {
				setChosen(next);
				onChange?.(toDate(next));
			}}
			values={[
				...(current ? [{ value: current, label: formatDate(current) }] : []),
				{ value: "", label: "Never" },
				...lifetimes.map(([label]) => ({
					value: label,
					label: `In ${label}`,
				})),
			]}
		/>
	);
}

export function IconAction({
	label,
	icon: Icon,
	danger,
	onClick,
}: {
	label: string;
	icon: ComponentType<{ className?: string }>;
	danger?: boolean;
	onClick(): void;
}) {
	return (
		<Hint text={label}>
			<button
				type="button"
				className={`icon-button pointer-coarse:size-11 ${danger ? "hover:text-destructive!" : ""}`}
				aria-label={label}
				onClick={onClick}
			>
				<Icon className="size-4" />
			</button>
		</Hint>
	);
}

export function Download({
	label,
	href,
	name,
	icon: Icon,
}: {
	label: string;
	href: string;
	name: string;
	icon: ComponentType<{ className?: string }>;
}) {
	return (
		<Hint text={label}>
			<a
				className="icon-button pointer-coarse:size-11"
				aria-label={label}
				href={href}
				download={name}
			>
				<Icon className="size-4" />
			</a>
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

/** A list with its toolbar, skeleton, empty state and Incus's refusal. */
export function ListTab<T>({
	label,
	rows,
	error,
	columns,
	rowKey,
	actions,
	create,
}: {
	label: string;
	rows: T[] | undefined;
	error?: string;
	columns: Column<T>[];
	rowKey(row: T): string;
	actions?(row: T): ReactNode;
	/** The button that adds an item, above the list or inside it while empty. */
	create?: ReactNode;
}) {
	return (
		<div className="space-y-4">
			{create && !!rows?.length && (
				<div className="flex justify-end">{create}</div>
			)}
			{error && <Failure>{error}</Failure>}
			{(rows || !error) && (
				<DataTable
					label={label}
					loading={!rows}
					empty={<Empty action={create}>No {label.toLowerCase()} yet</Empty>}
					rows={rows ?? []}
					columns={columns}
					rowKey={rowKey}
					rowLabel={rowKey}
					actions={actions}
				/>
			)}
		</div>
	);
}

/** What can be read but not changed. */
export function Facts({
	fields,
}: {
	fields: readonly (readonly [string, ReactNode])[];
}) {
	return (
		<dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
			{fields.map(([label, value]) => (
				<div key={label} className="min-w-0">
					<dt className="text-[13px] text-muted-foreground">{label}</dt>
					<dd className="mt-1 break-words">{value || "None"}</dd>
				</div>
			))}
		</dl>
	);
}

export function UsedBy({
	paths,
}: {
	paths: readonly string[] | null | undefined;
}) {
	if (!paths?.length) return null;
	return (
		<div>
			<h3 className="text-[13px] text-muted-foreground">Used by</h3>
			<ul className="mt-1 space-y-1">
				{paths.map((path) => (
					<li key={path} className="break-all">
						{path.replace("/1.0/", "")}
					</li>
				))}
			</ul>
		</div>
	);
}
