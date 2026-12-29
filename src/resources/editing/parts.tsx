// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { message } from "@/instance/api";
import { Dialog } from "@/instance/ui";
import { AddIcon, RemoveIcon } from "@/layout/icons";
import type { Config } from "./api.ts";
import type { KeyInfo } from "./keys.ts";

/** A dialog that keeps Escape from also closing the panel around it. */
export function Modal(props: ComponentProps<typeof Dialog>) {
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: only stops a key from going further.
		<div onKeyDown={(e) => e.key === "Escape" && e.stopPropagation()}>
			<Dialog {...props} />
		</div>
	);
}

export function Tabs({
	tabs,
}: {
	tabs: (false | undefined | { label: string; content: ReactNode })[];
}) {
	const shown = tabs.filter((tab) => !!tab);
	const [chosen, setChosen] = useState(shown[0]?.label);
	const current = shown.find(({ label }) => label === chosen) ?? shown[0];
	return (
		<div className="space-y-5">
			{shown.length > 1 && (
				<div role="tablist" className="tabs">
					{shown.map(({ label }) => (
						<button
							key={label}
							type="button"
							role="tab"
							aria-selected={label === current?.label}
							onClick={() => setChosen(label)}
							className={`tab ${label === current?.label ? "active" : ""}`}
						>
							{label}
						</button>
					))}
				</div>
			)}
			<div role="tabpanel">{current?.content}</div>
		</div>
	);
}

export const AddButton = ({
	children,
	onClick,
}: {
	children: ReactNode;
	onClick(): void;
}) => (
	<button type="button" className="control" onClick={onClick}>
		<AddIcon className="size-4 text-primary" />
		{children}
	</button>
);

/** A button for work without a form; Incus's refusal stays next to it. */
export function ActionButton({
	children,
	icon: Icon,
	run,
}: {
	children: ReactNode;
	icon?: typeof AddIcon;
	run(): Promise<unknown>;
}) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	return (
		<>
			<button
				type="button"
				className="control disabled:opacity-50"
				disabled={busy}
				onClick={async () => {
					setBusy(true);
					setError(undefined);
					try {
						await run();
					} catch (cause) {
						setError(message(cause));
					}
					setBusy(false);
				}}
			>
				{Icon && <Icon className="size-4 text-primary" />}
				<span className={busy ? "animate-pulse" : ""}>{children}</span>
			</button>
			{error && (
				<p role="alert" className="w-full break-words text-destructive">
					{error}
				</p>
			)}
		</>
	);
}

const Remove = ({ label, onClick }: { label: string; onClick(): void }) => (
	<button
		type="button"
		className="icon-button hover:text-destructive! pointer-coarse:size-11"
		aria-label={label}
		title={label}
		onClick={onClick}
	>
		<RemoveIcon className="size-4" />
	</button>
);

let lastId = 0;
const newId = () => ++lastId;

interface Pair {
	id: number;
	key: string;
	value: string;
}

/** Keys Incus writes itself, kept as they are and not shown. */
const internal = (key: string) =>
	key.startsWith("volatile.") || key.startsWith("image.");

/** Free-form key and value rows. Mount it again to take a new value. */
export function ConfigEditor({
	label = "Configuration",
	value,
	onChange,
	keys = [],
	hidden = internal,
}: {
	label?: string;
	value: Config | null | undefined;
	onChange(next: Config): void;
	keys?: KeyInfo[];
	hidden?(key: string): boolean;
}) {
	const list = useId();
	const [rows, setRows] = useState<Pair[]>(() =>
		Object.entries(value ?? {})
			.filter(([key]) => !hidden(key))
			.map(([key, text]) => ({ id: newId(), key, value: text })),
	);
	const change = (next: Pair[]) => {
		setRows(next);
		onChange(
			Object.fromEntries([
				...Object.entries(value ?? {}).filter(([key]) => hidden(key)),
				...next
					.filter(({ key }) => key.trim())
					.map((row) => [row.key.trim(), row.value]),
			]),
		);
	};
	return (
		<fieldset className="space-y-2">
			<legend className="mb-2 text-sm font-medium">{label}</legend>
			<datalist id={list}>
				{keys
					.filter(({ name }) => !rows.some(({ key }) => key === name))
					.map(({ name, hint }) => (
						<option key={name} value={name}>
							{hint}
						</option>
					))}
			</datalist>
			{rows.map((row) => {
				const edit = (next: Partial<Pair>) =>
					change(
						rows.map((item) =>
							item.id === row.id ? { ...item, ...next } : item,
						),
					);
				const hint = keys.find(({ name }) => name === row.key)?.hint;
				const twice = rows.some(
					(other) => other.id !== row.id && other.key.trim() === row.key.trim(),
				);
				return (
					<div key={row.id} className="group/pair flex items-start gap-2">
						<div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
							<input
								ref={(input) =>
									input?.setCustomValidity(
										twice && row.key ? "This key is set twice" : "",
									)
								}
								aria-label="Key"
								placeholder="Key"
								title={hint}
								list={list}
								required={!!row.value}
								spellCheck={false}
								autoComplete="off"
								className="input font-mono"
								value={row.key}
								onChange={(event) => edit({ key: event.target.value })}
							/>
							<textarea
								aria-label={`Value of ${row.key || "new key"}`}
								placeholder="Value"
								spellCheck={false}
								rows={Math.min(8, row.value.split("\n").length)}
								className="input font-mono"
								value={row.value}
								onChange={(event) => edit({ value: event.target.value })}
							/>
							{hint && (
								<p className="hidden text-[13px] text-muted-foreground group-focus-within/pair:block sm:col-span-2">
									{hint}
								</p>
							)}
						</div>
						<Remove
							label={`Remove ${row.key || "key"}`}
							onClick={() => change(rows.filter((item) => item.id !== row.id))}
						/>
					</div>
				);
			})}
			<button
				type="button"
				className="control"
				onClick={() => change([...rows, { id: newId(), key: "", value: "" }])}
			>
				<AddIcon className="size-4 text-primary" />
				Key
			</button>
		</fieldset>
	);
}

export interface Spec {
	key: string;
	label: string;
	options?: string[];
	placeholder?: string;
	required?: boolean;
	kind?: "number" | "check" | "list";
	/** Spans the whole row. */
	wide?: boolean;
}

type Row = Record<string, unknown>;

/** An array of small objects, such as rules or ports, one block each. */
export function RowsEditor<T extends object>({
	label,
	noun,
	specs,
	value,
	onChange,
	blank,
}: {
	label: string;
	noun: string;
	specs: Spec[];
	value: T[] | null | undefined;
	onChange(next: T[]): void;
	blank: NoInfer<T>;
}) {
	const [rows, setRows] = useState<{ id: number; row: Row }[]>(() =>
		(value ?? []).map((row) => ({ id: newId(), row: row as Row })),
	);
	const change = (next: typeof rows) => {
		setRows(next);
		onChange(next.map(({ row }) => row as T));
	};
	return (
		<fieldset className="space-y-3">
			<legend className="mb-2 text-sm font-medium">{label}</legend>
			{rows.map(({ id, row }, index) => {
				const set = (key: string, next: unknown) =>
					change(
						rows.map((item) =>
							item.id === id ? { id, row: { ...item.row, [key]: next } } : item,
						),
					);
				return (
					<div key={id} className="flex items-start gap-2 border-b pb-3">
						<div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
							{specs.map((spec) => {
								const name = `${noun} ${index + 1} ${spec.label}`;
								const current = row[spec.key];
								if (spec.kind === "check")
									return (
										<label
											key={spec.key}
											className="flex cursor-pointer items-center gap-2 self-end py-1.5"
										>
											<input
												type="checkbox"
												aria-label={name}
												checked={!!current}
												onChange={(e) => set(spec.key, e.target.checked)}
												className="size-4 cursor-pointer accent-primary"
											/>
											{spec.label}
										</label>
									);
								const text = Array.isArray(current)
									? current.join(",")
									: String(current ?? "");
								return (
									// biome-ignore lint/a11y/noLabelWithoutControl: the control is the child.
									<label
										key={spec.key}
										className={`block min-w-0 ${spec.wide ? "col-span-2" : ""}`}
									>
										<span className="mb-1 block text-[13px] text-muted-foreground">
											{spec.label}
										</span>
										{spec.options ? (
											<select
												aria-label={name}
												className="input cursor-pointer"
												value={text}
												onChange={(e) => set(spec.key, e.target.value)}
											>
												{[...new Set([text, ...spec.options])].map((option) => (
													<option key={option} value={option}>
														{option || "Any"}
													</option>
												))}
											</select>
										) : (
											<input
												aria-label={name}
												className="input"
												type={spec.kind === "number" ? "number" : "text"}
												min={spec.kind === "number" ? 0 : undefined}
												required={spec.required}
												placeholder={spec.placeholder}
												spellCheck={false}
												value={text}
												onChange={(e) =>
													set(
														spec.key,
														spec.kind === "number"
															? Number(e.target.value)
															: spec.kind === "list"
																? e.target.value.split(",")
																: e.target.value,
													)
												}
											/>
										)}
									</label>
								);
							})}
						</div>
						<Remove
							label={`Remove ${noun} ${index + 1}`}
							onClick={() => change(rows.filter((item) => item.id !== id))}
						/>
					</div>
				);
			})}
			<button
				type="button"
				className="control"
				onClick={() =>
					change([...rows, { id: newId(), row: { ...(blank as Row) } }])
				}
			>
				<AddIcon className="size-4 text-primary" />
				{noun}
			</button>
		</fieldset>
	);
}
