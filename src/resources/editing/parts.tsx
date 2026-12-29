// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Autocomplete } from "@base-ui/react/autocomplete";
import { type ReactNode, useState } from "react";
import { message } from "@/instance/api";
import {
	AddButton,
	Checkbox,
	Info,
	RemoveButton,
	Select,
} from "@/layout/controls";
import type { AddIcon } from "@/layout/icons";
import type { Config } from "./api.ts";
import type { KeyInfo } from "./keys.ts";
import { Label, options } from "./ui.tsx";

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

export { AddButton } from "@/layout/controls";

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

/** A key field that suggests the documented names without forcing one. */
function KeyInput({
	value,
	suggestions,
	required,
	invalid,
	onChange,
}: {
	value: string;
	suggestions: KeyInfo[];
	required: boolean;
	invalid: boolean;
	onChange(value: string): void;
}) {
	return (
		<Autocomplete.Root
			items={suggestions}
			itemToStringValue={(item: KeyInfo) => item.name}
			value={value}
			onValueChange={onChange}
			limit={50}
		>
			<Autocomplete.Input
				aria-label="Key"
				aria-invalid={invalid}
				placeholder="Key"
				required={required}
				spellCheck={false}
				autoComplete="off"
				className="input font-mono aria-invalid:border-destructive"
			/>
			<Autocomplete.Portal>
				<Autocomplete.Positioner sideOffset={6} className="z-70 outline-none">
					<Autocomplete.Popup className="floating max-h-[min(18rem,var(--available-height))] w-[max(var(--anchor-width),18rem)] max-w-(--available-width) overflow-y-auto empty:hidden">
						<Autocomplete.List>
							{(item: KeyInfo) => (
								<Autocomplete.Item
									key={item.name}
									value={item}
									className="floating-item h-auto! flex-col items-start! gap-0! py-1.5"
								>
									<span className="font-mono text-[13px]">{item.name}</span>
									<span className="max-w-full truncate text-[13px] text-muted-foreground">
										{item.hint}
									</span>
								</Autocomplete.Item>
							)}
						</Autocomplete.List>
					</Autocomplete.Popup>
				</Autocomplete.Positioner>
			</Autocomplete.Portal>
		</Autocomplete.Root>
	);
}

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
			{rows.map((row) => {
				const edit = (next: Partial<Pair>) =>
					change(
						rows.map((item) =>
							item.id === row.id ? { ...item, ...next } : item,
						),
					);
				const known = keys.find(({ name }) => name === row.key);
				const twice = rows.some(
					(other) => other.id !== row.id && other.key.trim() === row.key.trim(),
				);
				return (
					<div key={row.id} className="group/pair flex items-start gap-2">
						<div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
							<div className="flex min-w-0 items-center gap-1">
								<KeyInput
									value={row.key}
									suggestions={keys.filter(
										({ name }) => !rows.some(({ key }) => key === name),
									)}
									required={!!row.value}
									invalid={twice && !!row.key}
									onChange={(key) => edit({ key })}
								/>
								{known?.hint && (
									<Info about={known.name} page={known.page}>
										<p className="text-foreground">{known.hint}</p>
										{known.more && (
											<p className="mt-1">{known.more.replaceAll("`", "")}</p>
										)}
										{known.fallback && (
											<p className="mt-1">
												Default: {known.fallback.replaceAll("`", "")}
											</p>
										)}
									</Info>
								)}
							</div>
							<textarea
								aria-label={`Value of ${row.key || "new key"}`}
								placeholder="Value"
								spellCheck={false}
								rows={Math.min(8, row.value.split("\n").length)}
								className="input font-mono"
								value={row.value}
								onChange={(event) => edit({ value: event.target.value })}
							/>
							{twice && row.key && (
								<p role="alert" className="text-destructive sm:col-span-2">
									This key is set twice
								</p>
							)}
						</div>
						<RemoveButton
							label={`Remove ${row.key || "key"}`}
							onClick={() => change(rows.filter((item) => item.id !== row.id))}
						/>
					</div>
				);
			})}
			<AddButton
				onClick={() => change([...rows, { id: newId(), key: "", value: "" }])}
			>
				Key
			</AddButton>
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
										<div key={spec.key} className="self-end py-1.5">
											<Checkbox
												label={spec.label}
												checked={!!current}
												onChange={(next) => set(spec.key, next)}
											/>
										</div>
									);
								const text = Array.isArray(current)
									? current.join(",")
									: String(current ?? "");
								const wide = `min-w-0 ${spec.wide ? "col-span-2" : ""}`;
								if (spec.options)
									return (
										<div key={spec.key} className={wide}>
											<Label>{spec.label}</Label>
											<Select
												label={name}
												value={text}
												options={options([...new Set([text, ...spec.options])])}
												onChange={(next) => set(spec.key, next)}
											/>
										</div>
									);
								return (
									<label key={spec.key} className={`block ${wide}`}>
										<Label>{spec.label}</Label>
										<input
											aria-label={name}
											className="input"
											inputMode={spec.kind === "number" ? "numeric" : undefined}
											pattern={spec.kind === "number" ? "[0-9]*" : undefined}
											required={spec.required}
											placeholder={spec.placeholder}
											spellCheck={false}
											value={text}
											onChange={(e) =>
												set(
													spec.key,
													spec.kind === "number"
														? e.target.value.replace(/\D/g, "") === ""
															? undefined
															: Number(e.target.value.replace(/\D/g, ""))
														: spec.kind === "list"
															? e.target.value.split(",")
															: e.target.value,
												)
											}
										/>
									</label>
								);
							})}
						</div>
						<RemoveButton
							label={`Remove ${noun} ${index + 1}`}
							onClick={() => change(rows.filter((item) => item.id !== id))}
						/>
					</div>
				);
			})}
			<AddButton
				onClick={() =>
					change([...rows, { id: newId(), row: { ...(blank as Row) } }])
				}
			>
				{noun}
			</AddButton>
		</fieldset>
	);
}
