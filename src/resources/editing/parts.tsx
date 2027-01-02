// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Autocomplete } from "@base-ui/react/autocomplete";
import {
	type KeyboardEvent as ReactKeyboardEvent,
	type ReactNode,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { useT } from "@/i18n";
import {
	AddButton,
	Checkbox,
	Info,
	RemoveButton,
	Select,
} from "@/layout/controls";
import { SearchField } from "@/layout/data-table";
import { type AddIcon, CheckIcon, CopyIcon } from "@/layout/icons";
import { Row as Fact } from "@/layout/pairs";
import { useReadOnly } from "@/layout/read-only";
import { isSecret, Secret } from "@/layout/secret";
import { BusyLabel, Spinner } from "@/layout/spinner";
import { type TaskWords, track } from "@/layout/task";
import type { Report } from "@/monitoring/api";
import type { Config } from "./api.ts";
import type { KeyInfo } from "./keys.ts";
import { Label, options } from "./ui.tsx";

export function Tabs({
	tabs,
	initial,
	onChoose,
}: {
	tabs: (false | undefined | { label: string; content: ReactNode })[];
	/** The one the address of the page opens, when it is not the first. */
	initial?: string;
	onChoose?(label: string): void;
}) {
	const t = useT();
	const base = useId();
	const refs = useRef<Record<string, HTMLButtonElement | null>>({});
	const shown = tabs.filter((tab) => !!tab);
	const [chosen, setChosen] = useState(initial ?? shown[0]?.label);
	const current = shown.find(({ label }) => label === chosen) ?? shown[0];
	const active = Math.max(
		0,
		shown.findIndex(({ label }) => label === current?.label),
	);
	const choose = (label: string) => {
		setChosen(label);
		onChoose?.(label);
	};
	const pick = (index: number) => {
		const next = shown[index];
		if (!next) return;
		choose(next.label);
		refs.current[next.label]?.focus();
	};
	const move = (event: ReactKeyboardEvent, index: number) => {
		let target: number | undefined;
		if (event.key === "ArrowRight") target = (index + 1) % shown.length;
		else if (event.key === "ArrowLeft")
			target = (index - 1 + shown.length) % shown.length;
		else if (event.key === "Home") target = 0;
		else if (event.key === "End") target = shown.length - 1;
		if (target === undefined) return;
		event.preventDefault();
		pick(target);
	};
	return (
		<div className="space-y-5">
			{shown.length > 1 && (
				<div role="tablist" className="tabs">
					{shown.map(({ label }, index) => (
						<button
							key={label}
							ref={(node) => {
								refs.current[label] = node;
							}}
							id={`${base}-tab-${index}`}
							type="button"
							role="tab"
							aria-selected={label === current?.label}
							aria-controls={`${base}-panel`}
							tabIndex={label === current?.label ? 0 : -1}
							onClick={() => choose(label)}
							onKeyDown={(event) => move(event, index)}
							className={`tab ${label === current?.label ? "active" : ""}`}
						>
							{t(label)}
						</button>
					))}
				</div>
			)}
			<div
				role="tabpanel"
				id={`${base}-panel`}
				aria-labelledby={shown.length > 1 ? `${base}-tab-${active}` : undefined}
			>
				{current?.content}
			</div>
		</div>
	);
}

export { AddButton } from "@/layout/controls";

/** A button for work without a form, followed in a toast. */
export function ActionButton({
	children,
	icon: Icon,
	run,
	...words
}: Omit<TaskWords, "icon"> & {
	children: ReactNode;
	icon?: typeof AddIcon;
	/** Says that it worked even when it was quick, because nothing on the page shows it. */
	confirm?: boolean;
	run(report: Report): Promise<unknown>;
}) {
	const [busy, setBusy] = useState(false);
	return (
		<button
			type="button"
			className="control disabled:opacity-50"
			disabled={busy}
			aria-busy={busy}
			onClick={async () => {
				setBusy(true);
				const start = (): Promise<unknown> =>
					track({ ...words, icon: Icon, retry: () => void start() }, run).catch(
						() => {},
					);
				await start();
				setBusy(false);
			}}
		>
			{Icon ? (
				<>
					{busy ? (
						<Spinner size="sm" decorative />
					) : (
						<Icon className="size-4 text-muted-foreground" />
					)}
					<span>{children}</span>
				</>
			) : (
				<BusyLabel busy={busy}>{children}</BusyLabel>
			)}
		</button>
	);
}

/** Details of a documented key, shared by the row Info and the dropdown Info. */
function KeyInfoDetails({ info }: { info: KeyInfo }) {
	const t = useT();
	const fallback = info.fallback?.replaceAll("`", "") ?? "";
	const hint = withoutDefault(info.hint, !!fallback);
	const more = info.more
		? withoutDefault(info.more.replaceAll("`", ""), !!fallback)
		: "";
	return (
		<>
			{hint && <p className="text-foreground">{hint}</p>}
			{more && <p className="mt-1">{more}</p>}
			{fallback && (
				<div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-lg bg-muted/60 px-2.5 py-1.5">
					<span className="text-xs font-medium text-foreground">
						{t("Default")}
					</span>
					<span className="min-w-0 font-mono text-xs leading-5 break-words text-foreground">
						{info.name} <span className="text-muted-foreground">=</span>{" "}
						{fallback}
					</span>
				</div>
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
	flat = false,
	onChange,
}: {
	value: string;
	suggestions: KeyInfo[];
	required: boolean;
	invalid: boolean;
	/** Reads as plain mono text in a card, still editable and suggesting names. */
	flat?: boolean;
	onChange(value: string): void;
}) {
	const t = useT();
	const [open, setOpen] = useState(false);
	const [typing, setTyping] = useState(false);
	const matches = (item: KeyInfo, query: string) =>
		!typing || item.name.toLowerCase().includes(query.toLowerCase());
	// Without a name to suggest there is no list, not an empty one.
	const some = suggestions.some((item) => matches(item, value));
	return (
		<Autocomplete.Root
			items={suggestions}
			itemToStringValue={(item: KeyInfo) => item.name}
			value={value}
			onValueChange={(next, details) => {
				setTyping(details.reason === "input-change");
				onChange(next);
			}}
			open={open && some}
			onOpenChange={(next, details) => {
				setOpen(next);
				// Typing narrows the list; only opening it by hand shows every name.
				if (next && details.reason !== "input-change") setTyping(false);
			}}
			openOnInputClick
			autoHighlight
			filter={matches}
		>
			<Autocomplete.Input
				aria-label={t("Key")}
				aria-invalid={invalid}
				placeholder={t("Key")}
				required={required}
				spellCheck={false}
				autoComplete="off"
				className={
					flat
						? "input h-auto min-h-9 min-w-0 flex-1 border-transparent bg-transparent px-1.5 py-1 font-mono aria-invalid:border-destructive pointer-coarse:min-h-11"
						: "input font-mono aria-invalid:border-destructive"
				}
				onFocus={() => {
					setTyping(false);
					setOpen(true);
				}}
			/>
			<Autocomplete.Portal>
				<Autocomplete.Positioner sideOffset={6} className="z-70 outline-none">
					<Autocomplete.Popup className="floating max-h-[min(20rem,var(--available-height))] w-[max(var(--anchor-width),24rem)] max-w-(--available-width) overflow-y-auto empty:hidden">
						<Autocomplete.List>
							{(item: KeyInfo) => (
								<div key={item.name} className="key-option">
									<Autocomplete.Item value={item} className="key-option-item">
										<span className="min-w-0 font-mono text-[13px] leading-5 break-words">
											{item.name}
										</span>
										<span className="line-clamp-2 text-xs leading-4 text-muted-foreground">
											{item.hint}
										</span>
									</Autocomplete.Item>
									<div className="key-option-info">
										<Info about={item.name} page={item.page}>
											<KeyInfoDetails info={item} />
										</Info>
									</div>
								</div>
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
	/** Set on another page. */
	locked?: boolean;
	/** A secret nobody asked to see yet. */
	masked?: boolean;
}

/** Keys Incus writes itself, kept as they are and not shown. */
const internal = (key: string) =>
	key.startsWith("volatile.") || key.startsWith("image.");

/** Drops a default stated in the prose when the default block shows it. */
const withoutDefault = (text: string, shown: boolean) =>
	shown
		? text.replace(/\s*\bDefault:\s*[\s\S]*?(?:\.(?=\s|$|\))|$)/gi, "").trim()
		: text.trim();

function KeyCopy({ value }: { value: string }) {
	const t = useT();
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copied) return;
		const timer = setTimeout(() => setCopied(false), 1400);
		return () => clearTimeout(timer);
	}, [copied]);
	return (
		<button
			type="button"
			aria-label={
				copied ? t("{value} copied", { value }) : t("Copy {value}", { value })
			}
			data-copied={copied ? "" : undefined}
			className="copy size-9 shrink-0 items-center justify-center pointer-coarse:size-11"
			onClick={() => {
				navigator.clipboard.writeText(value).then(
					() => setCopied(true),
					() => {},
				);
			}}
		>
			<span aria-hidden="true" className="copy-icons">
				<CopyIcon />
				<CheckIcon />
			</span>
		</button>
	);
}

const valueField =
	"input font-mono max-h-56 overflow-auto lg:max-h-80 pointer-coarse:min-h-11 pointer-coarse:text-base";

/** A long value stays in a capped block until someone opens it to edit. */
function ConfigValue({
	label,
	value,
	onChange,
}: {
	label: string;
	value: string;
	onChange(value: string): void;
}) {
	const t = useT();
	const [long, setLong] = useState(() => value.split("\n").length > 10);
	const [editing, setEditing] = useState(() => value.split("\n").length <= 10);
	const [openedWith, setOpenedWith] = useState(value);
	if (long && !editing)
		return (
			<>
				<pre className="max-h-56 overflow-auto rounded-lg bg-muted px-3 py-2 font-mono text-[13px] leading-5 whitespace-pre-wrap [overflow-wrap:anywhere] lg:max-h-80">
					{value}
				</pre>
				<button
					type="button"
					className="control tinted mt-2 w-full pointer-coarse:h-11 lg:w-auto"
					onClick={() => {
						setOpenedWith(value);
						setEditing(true);
					}}
				>
					{t("Edit")}
				</button>
			</>
		);
	return (
		<>
			<textarea
				aria-label={label}
				placeholder={t("Value")}
				spellCheck={false}
				rows={Math.min(8, value.split("\n").length)}
				className={valueField}
				value={value}
				onChange={(event) => onChange(event.target.value)}
			/>
			{long && editing && (
				<div className="mt-2 flex flex-wrap gap-2">
					<button
						type="button"
						className="control tinted pointer-coarse:h-11"
						onClick={() => {
							const staysLong = value.split("\n").length > 10;
							setLong(staysLong);
							setEditing(!staysLong);
						}}
					>
						{t("Done")}
					</button>
					<button
						type="button"
						className="control pointer-coarse:h-11"
						onClick={() => {
							onChange(openedWith);
							const wasLong = openedWith.split("\n").length > 10;
							setLong(wasLong);
							setEditing(!wasLong);
						}}
					>
						{t("Cancel")}
					</button>
				</div>
			)}
		</>
	);
}

/** Where logs are sent: reading that address is enough to read them. */
const address = /^logging\..+\.target\.address$/;
const hides = (key: string, value: string) =>
	isSecret(key, value) || (value !== "" && address.test(key));

/** What is set, for someone who cannot change it. */
function ConfigFacts({
	label,
	entries,
}: {
	label: string;
	entries: [key: string, value: string][];
}) {
	const t = useT();
	return (
		<section aria-label={label}>
			<h3 className="mb-2 text-sm font-medium">{label}</h3>
			{entries.length ? (
				<dl className="striped -mx-1.5 text-sm sm:-mx-3">
					{entries.map(([key, value]) =>
						hides(key, value) || !value.includes("\n") ? (
							<Fact key={key} label={key}>
								{hides(key, value) ? (
									<Secret name={key} value={value} />
								) : (
									value
								)}
							</Fact>
						) : (
							<div key={key} className="rounded-lg px-1.5 py-2 sm:px-3">
								<dt className="text-muted-foreground">{key}</dt>
								<dd className="mt-2 max-h-80 overflow-auto font-mono text-[13px] leading-5 whitespace-pre-wrap">
									{value}
								</dd>
							</div>
						),
					)}
				</dl>
			) : (
				<p className="text-sm text-muted-foreground">{t("None")}</p>
			)}
		</section>
	);
}

/** Free-form key and value rows. Mount it again to take a new value. */
export function ConfigEditor({
	label = "Configuration",
	value,
	onChange,
	keys = [],
	hidden = internal,
	variant = "inline",
	filterable = false,
	elsewhere,
}: {
	label?: string;
	value: Config | null | undefined;
	onChange(next: Config): void;
	keys?: KeyInfo[];
	hidden?(key: string): boolean;
	/** Server settings use cards with capped values; other forms stay inline. */
	variant?: "inline" | "cards";
	filterable?: boolean;
	/** A link to the page that sets a key, which is then only shown here. Cards only. */
	elsewhere?(key: string): ReactNode;
}) {
	const t = useT();
	const [rows, setRows] = useState<Pair[]>(() =>
		Object.entries(value ?? {})
			.filter(([key]) => !hidden(key))
			.map(([key, text]) => ({
				id: newId(),
				key,
				value: text,
				// Only the keys already set: one being typed never locks itself.
				locked: !!elsewhere?.(key),
				masked: hides(key, text),
			})),
	);
	const readOnly = useReadOnly();
	const reveal = (id: number) =>
		setRows((current) =>
			current.map((row) => (row.id === id ? { ...row, masked: false } : row)),
		);
	const [filter, setFilter] = useState("");
	const term = filter.trim().toLowerCase();
	const visible =
		variant === "cards" && term
			? rows.filter((row) => row.key.toLowerCase().includes(term))
			: rows;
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
	if (readOnly)
		return (
			<ConfigFacts
				label={t(label)}
				entries={Object.entries(value ?? {}).filter(([key]) => !hidden(key))}
			/>
		);
	if (variant === "cards")
		return (
			<fieldset className="config-editor min-w-0 space-y-3">
				<legend className="sr-only">{t(label)}</legend>
				{filterable && (
					<div className="sticky top-[calc(var(--safe-top)+var(--header-height,3.25rem))] z-10 bg-background py-2 md:top-0">
						<SearchField
							label={t("Filter keys")}
							placeholder={t("Filter keys")}
							value={filter}
							onChange={setFilter}
							className=""
						/>
					</div>
				)}
				{term && !visible.length && (
					<p className="text-[13px] text-muted-foreground">
						{t("No keys match this filter")}
					</p>
				)}
				{visible.map((row) => {
					if (row.locked)
						return (
							<div
								key={row.id}
								className="enter grid items-center gap-x-4 gap-y-1 rounded-xl border bg-card p-3 sm:p-4 lg:grid-cols-[minmax(20rem,2fr)_minmax(0,3fr)_2.25rem]"
							>
								<span className="ident min-w-0 px-2 break-all">{row.key}</span>
								<div className="flex min-h-9 min-w-0 items-center gap-4 px-2 lg:col-span-2 lg:pl-3">
									<span className="ident min-w-0 flex-1 truncate text-muted-foreground">
										{row.masked ? "••••••••" : row.value}
									</span>
									{elsewhere?.(row.key)}
								</div>
							</div>
						);
					const edit = (next: Partial<Pair>) =>
						change(
							rows.map((item) =>
								item.id === row.id ? { ...item, ...next } : item,
							),
						);
					const known = keys.find(({ name }) => name === row.key);
					const twice = rows.some(
						(other) =>
							other.id !== row.id && other.key.trim() === row.key.trim(),
					);
					const label = t("Value of {value}", {
						value: row.key || t("new key"),
					});
					return (
						<div
							key={row.id}
							className="enter rounded-xl border bg-card p-3 sm:p-4"
						>
							<div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 gap-y-2 lg:grid-cols-[minmax(20rem,2fr)_minmax(0,3fr)_auto] lg:items-start lg:gap-x-4">
								<div className="flex min-w-0 items-center gap-0.5 lg:col-start-1 lg:row-start-1">
									<KeyInput
										value={row.key}
										suggestions={keys.filter(
											({ name }) =>
												!rows.some(
													(other) => other.id !== row.id && other.key === name,
												),
										)}
										required={!!row.value}
										invalid={twice && !!row.key}
										flat
										onChange={(key) => edit({ key })}
									/>
									{keys.length > 0 && known && (
										<span className="flex shrink-0 justify-center">
											<Info about={known.name} page={known.page}>
												<KeyInfoDetails info={known} />
											</Info>
										</span>
									)}
									{row.key && <KeyCopy value={row.key} />}
								</div>
								<div className="col-span-2 col-start-1 row-start-2 min-w-0 lg:col-span-1 lg:col-start-2 lg:row-start-1">
									{row.masked ? (
										<Secret
											name={row.key}
											value={row.value}
											onShow={() => reveal(row.id)}
										/>
									) : (
										<ConfigValue
											label={label}
											value={row.value}
											onChange={(next) => edit({ value: next })}
										/>
									)}
									{twice && row.key && (
										<p role="alert" className="mt-1 text-destructive">
											{t("This key is set twice")}
										</p>
									)}
								</div>
								<div className="col-start-2 row-start-1 lg:col-start-3 lg:row-start-1">
									<RemoveButton
										label={t("Remove {value}", {
											value: row.key || t("new key"),
										})}
										onClick={() =>
											change(rows.filter((item) => item.id !== row.id))
										}
									/>
								</div>
							</div>
						</div>
					);
				})}
				<AddButton
					onClick={() => {
						setFilter("");
						change([...rows, { id: newId(), key: "", value: "" }]);
					}}
				>
					{t("Key")}
				</AddButton>
			</fieldset>
		);
	return (
		<fieldset className="config-editor space-y-2">
			<legend className="mb-2 text-sm font-medium">{t(label)}</legend>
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
					<div
						key={row.id}
						className="enter group/pair flex items-start gap-2 max-sm:not-first-of-type:pt-2"
					>
						<div className="config-pair">
							<div className="flex min-w-0 items-center gap-1">
								<KeyInput
									value={row.key}
									suggestions={keys.filter(
										({ name }) =>
											!rows.some(
												(other) => other.id !== row.id && other.key === name,
											),
									)}
									required={!!row.value}
									invalid={twice && !!row.key}
									onChange={(key) => edit({ key })}
								/>
								{keys.length > 0 && (
									<span className="flex w-5 shrink-0 justify-center">
										{known && (
											<Info about={known.name} page={known.page}>
												<KeyInfoDetails info={known} />
											</Info>
										)}
									</span>
								)}
							</div>
							{row.masked ? (
								<Secret
									name={row.key}
									value={row.value}
									onShow={() => reveal(row.id)}
								/>
							) : (
								<textarea
									aria-label={t("Value of {value}", {
										value: row.key || t("new key"),
									})}
									placeholder={t("Value")}
									spellCheck={false}
									rows={Math.min(8, row.value.split("\n").length)}
									className="input font-mono"
									value={row.value}
									onChange={(event) => edit({ value: event.target.value })}
								/>
							)}
							{twice && row.key && (
								<p role="alert" className="text-destructive lg:col-span-2">
									{t("This key is set twice")}
								</p>
							)}
						</div>
						<RemoveButton
							label={t("Remove {value}", { value: row.key || t("new key") })}
							onClick={() => change(rows.filter((item) => item.id !== row.id))}
						/>
					</div>
				);
			})}
			<AddButton
				onClick={() => change([...rows, { id: newId(), key: "", value: "" }])}
			>
				{t("Key")}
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
	const t = useT();
	const nounLabel = t(noun);
	const readOnly = useReadOnly();
	const [rows, setRows] = useState<{ id: number; row: Row }[]>(() =>
		(value ?? []).map((row) => ({ id: newId(), row: row as Row })),
	);
	const change = (next: typeof rows) => {
		setRows(next);
		onChange(next.map(({ row }) => row as T));
	};
	return (
		<fieldset className="rows-editor space-y-3">
			<legend className="mb-2 text-sm font-medium">{t(label)}</legend>
			{readOnly && !rows.length && (
				<p className="text-muted-foreground">{t("None")}</p>
			)}
			{rows.map(({ id, row }, index) => {
				const set = (key: string, next: unknown) =>
					change(
						rows.map((item) =>
							item.id === id ? { id, row: { ...item.row, [key]: next } } : item,
						),
					);
				return (
					<div key={id} className="flex items-start gap-2 border-b pb-3">
						<div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
							{specs.map((spec) => {
								const specLabel = t(spec.label);
								const name = t("{noun} {value} {label}", {
									noun: nounLabel,
									value: index + 1,
									label: specLabel,
								});
								const current = row[spec.key];
								if (spec.kind === "check")
									return (
										<div key={spec.key} className="self-end py-1.5">
											<Checkbox
												label={specLabel}
												checked={!!current}
												onChange={(next) => set(spec.key, next)}
											/>
										</div>
									);
								const text = Array.isArray(current)
									? current.join(",")
									: String(current ?? "");
								const wide = spec.wide
									? "field min-w-0 sm:col-span-2"
									: "field min-w-0";
								if (spec.options)
									return (
										<div key={spec.key} className={wide}>
											<Label>{specLabel}</Label>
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
										<Label>{specLabel}</Label>
										<input
											aria-label={name}
											className="input"
											inputMode={spec.kind === "number" ? "numeric" : undefined}
											pattern={spec.kind === "number" ? "[0-9]*" : undefined}
											required={spec.required}
											placeholder={
												spec.placeholder ? t(spec.placeholder) : undefined
											}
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
							label={t("Remove {noun} {value}", {
								noun: nounLabel,
								value: index + 1,
							})}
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
				{nounLabel}
			</AddButton>
		</fieldset>
	);
}
