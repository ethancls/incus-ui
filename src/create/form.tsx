// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	type ComponentProps,
	createContext,
	type DragEvent,
	type FormEvent,
	type ReactNode,
	useContext,
	useId,
	useRef,
	useState,
} from "react";
import { flushSync } from "react-dom";
import { useCan } from "@/auth/rights";
import { useT } from "@/i18n";
import { Glyph, Hint, Select } from "@/layout/controls";
import { announceCreated } from "@/layout/created";
import { DiceIcon, UploadIcon } from "@/layout/icons";
import { BusyLabel } from "@/layout/spinner";
import { Cancelled, track } from "@/layout/task";
import { formatBytes } from "@/monitoring/format";
import { useProjectScope } from "../../shared/state/src/index.ts";
import { path, type Report, useList } from "./api.ts";
import { kinds } from "./kinds.ts";
import { randomName } from "./random-name.ts";
import {
	CreateKindContext,
	cancelCreate,
	createAction,
	useCreatePresets,
	useMarkSending,
} from "./store.ts";

/** Ties a control to the label shown above it. */
const FieldId = createContext<string | undefined>(undefined);

const useField = () => {
	const id = useContext(FieldId);
	return { id, "aria-labelledby": id && `${id}-label` };
};

/** The line above a control, with its explanation when it needs one. */
export function Label({
	children,
	info,
	...props
}: ComponentProps<"label"> & { info?: ReactNode }) {
	return (
		<div className="field-label">
			{/* biome-ignore lint/a11y/noLabelWithoutControl: htmlFor comes with the props. */}
			<label {...props}>{children}</label>
			{info}
		</div>
	);
}

/**
 * How much of a section's row a field takes. A wide form has four columns and a narrow one
 * two: 2 fills half of four or all of two, 3 leaves one column beside it in both, and "half"
 * is half of the row as soon as its choices fit there.
 */
export type Span = 2 | 3 | "half" | "full";

export function Field({
	label,
	info,
	span,
	children,
}: {
	label: string;
	info?: ReactNode;
	span?: Span;
	children: ReactNode;
}) {
	const t = useT();
	const id = useId();
	return (
		<div className="field min-w-0" data-span={span}>
			<Label id={`${id}-label`} htmlFor={id} info={info}>
				{t(label)}
			</Label>
			<FieldId value={id}>{children}</FieldId>
		</div>
	);
}

/** A select with its visible label; a plain list of names is enough. */
export function Choose({
	label,
	info,
	span,
	options,
	...props
}: Omit<ComponentProps<typeof Select>, "options"> & {
	info?: ReactNode;
	span?: Span;
	options: ComponentProps<typeof Select>["options"] | string[] | undefined;
}) {
	const t = useT();
	return (
		<div className="field min-w-0" data-span={span}>
			<Label info={info}>{t(label)}</Label>
			<Select
				{...props}
				label={label}
				options={(options ?? []).map((option) =>
					typeof option === "string"
						? { value: option, label: option }
						: option,
				)}
				className="pointer-coarse:h-11!"
			/>
		</div>
	);
}

export const Input = (props: ComponentProps<"input">) => (
	<input
		autoComplete="off"
		spellCheck={false}
		{...useField()}
		{...props}
		className="field-input"
	/>
);

/** The name of a new item, with a button that makes one up. */
export function NameInput({
	make = randomName,
	...props
}: ComponentProps<"input"> & { make?(): string }) {
	const t = useT();
	const frame = useRef<HTMLDivElement>(null);
	const generate = () => {
		const input = frame.current?.querySelector("input");
		if (!input) return;
		// Goes through the field itself, so it counts as typing for the form.
		Object.getOwnPropertyDescriptor(
			HTMLInputElement.prototype,
			"value",
		)?.set?.call(input, make());
		input.dispatchEvent(new Event("input", { bubbles: true }));
	};
	return (
		<div ref={frame} className="name-input relative">
			<Input required data-required-message="Give a name" {...props} />
			<Hint text={t("Random name")}>
				<button
					type="button"
					aria-label={t("Random name")}
					onClick={generate}
					className="icon-button absolute! top-0 right-0 pointer-coarse:size-11!"
				>
					<DiceIcon className="size-[18px]" />
				</button>
			</Hint>
		</div>
	);
}

/** A text field for numbers: no spinners, and a comma works as a decimal point. */
export function NumberInput({
	decimal = false,
	onValue,
	...props
}: ComponentProps<"input"> & {
	decimal?: boolean;
	onValue(value: string): void;
}) {
	const t = useT();
	return (
		<Input
			inputMode={decimal ? "decimal" : "numeric"}
			pattern={decimal ? "[0-9]*[.]?[0-9]+" : "[1-9][0-9]*"}
			data-hint={decimal ? t("A number") : t("A whole number")}
			onChange={(event) => onValue(event.target.value.replace(",", "."))}
			{...props}
		/>
	);
}

export const TextArea = (props: ComponentProps<"textarea">) => (
	<textarea
		spellCheck={false}
		rows={1}
		{...useField()}
		{...props}
		className="field-input font-mono text-[13px]"
	/>
);

export function FileDrop({
	label,
	span = "full",
	accept,
	file,
	onFile,
}: {
	label: string;
	span?: Span;
	accept?: string;
	file: File | undefined;
	onFile(file: File): void;
}) {
	const [over, setOver] = useState(false);
	const drop = (event: DragEvent) => {
		event.preventDefault();
		setOver(false);
		const next = event.dataTransfer.files[0];
		if (next) onFile(next);
	};
	return (
		<label
			onDragOver={(event) => {
				event.preventDefault();
				setOver(true);
			}}
			onDragLeave={() => setOver(false)}
			onDrop={drop}
			data-over={over ? "" : undefined}
			data-span={span}
			className="field flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-(--faint) p-4 text-center transition-colors duration-150 hover:border-primary hover:bg-primary/5 has-focus-visible:ring-2 has-focus-visible:ring-ring/60 data-over:border-primary data-over:bg-primary/5"
		>
			<UploadIcon className="size-4 text-primary" />
			<span className="max-w-full break-all">{file?.name ?? label}</span>
			{file && (
				<span className="text-[13px] text-muted-foreground tabular-nums">
					{formatBytes(file.size)}
				</span>
			)}
			<input
				type="file"
				aria-label={label}
				accept={accept}
				className="sr-only"
				onChange={(event) => {
					const next = event.target.files?.[0];
					if (next) onFile(next);
				}}
			/>
		</label>
	);
}

/** One part of a form under its name; the fields of every part share the same columns. */
export function Section({
	title,
	info,
	note,
	children,
}: {
	title: string;
	info?: ReactNode;
	/** A short fact about the whole part, across from its name. */
	note?: ReactNode;
	children: ReactNode;
}) {
	const t = useT();
	const id = useId();
	return (
		<section aria-labelledby={id} className="form-section">
			<div className="form-heading">
				<h2 id={id}>{t(title)}</h2>
				{info}
				{note && <p>{note}</p>}
			</div>
			<div className="form-grid">{children}</div>
		</section>
	);
}

/** The first part of every form: the name, one more choice if there is one, the description. */
export function Identity({
	children,
	beside,
	description,
	onDescription,
}: {
	/** The field that names the item. */
	children: ReactNode;
	beside?: ReactNode;
	description: string;
	onDescription(description: string): void;
}) {
	const t = useT();
	return (
		<Section title="Identity">
			{children}
			{beside}
			<Field label={t("Description")} span={beside ? 2 : 3}>
				<Input
					value={description}
					onChange={(event) => onDescription(event.target.value)}
				/>
			</Field>
		</Section>
	);
}

/** Check boxes on the line of the fields beside them. */
export const Checks = ({
	span,
	children,
}: {
	span?: Span;
	children: ReactNode;
}) => (
	<div className="form-checks" data-span={span}>
		{children}
	</div>
);

export function Advanced({
	label = "Advanced",
	defaultOpen = false,
	children,
}: {
	label?: string;
	defaultOpen?: boolean;
	children: ReactNode;
}) {
	const t = useT();
	const [open, setOpen] = useState(defaultOpen);
	const id = useId();
	return (
		// A hidden invalid field cannot be shown by the browser.
		<div onInvalidCapture={() => setOpen(true)}>
			<button
				type="button"
				aria-expanded={open}
				aria-controls={id}
				onClick={() => setOpen(!open)}
				className="row -mx-2 flex h-8 items-center gap-2 px-2 text-muted-foreground hover:text-foreground"
			>
				<Glyph
					name="next"
					className={`transition-transform duration-150 ${open ? "rotate-90" : ""}`}
				/>
				{t(label)}
			</button>
			<div id={id} hidden={!open} className="space-y-4 pt-3">
				{children}
			</div>
		</div>
	);
}

/** Project of the new item, starting from the one being looked at, among those it can go to. */
export function useProject() {
	const t = useT();
	const { scope } = useProjectScope();
	const presets = useCreatePresets();
	const can = useCan();
	const action = createAction(useContext(CreateKindContext));
	const [chosen, setProject] = useState(
		presets?.project ?? scope.project ?? "default",
	);
	const { data: every } = useList<{ name: string }>(
		path(["projects"], { recursion: "1" }),
	);
	const data = every?.filter(({ name }) => can(action, name));
	const project =
		!data?.length || data.some(({ name }) => name === chosen)
			? chosen
			: data[0].name;
	const field =
		data && data.length > 1 ? (
			<Choose
				label={t("Project")}
				value={project}
				onChange={setProject}
				options={data.map(({ name }) => name)}
			/>
		) : null;
	return { project, field };
}

/** Keeps a list being looked at on the project that just received something. */
export function useShowProject() {
	const { scope, setScope } = useProjectScope();
	return (project: string) => {
		if (!scope.allProjects && scope.project !== project)
			setScope({ project, target: scope.target });
	};
}

const words = {
	create: {
		title: "Creating {name}",
		done: "{name} created",
		failed: "Could not create {name}",
	},
	import: {
		title: "Importing {name}",
		done: "{name} imported",
		failed: "Could not import {name}",
	},
	download: {
		title: "Downloading {name}",
		done: "{name} downloaded",
		failed: "Could not download {name}",
	},
} as const;

const reveal = (node: HTMLElement | null) =>
	node?.scrollIntoView?.({ block: "nearest" });

export function Form({
	name,
	work = "create",
	action = "Create",
	logo,
	summary = [],
	children,
	submit,
}: {
	/** What the new item is called in the messages about it. */
	name: string;
	work?: keyof typeof words;
	action?: string;
	/** Stands for the new item in the summary, instead of the icon of its kind. */
	logo?: ReactNode;
	/** What was chosen, beside the fields on a wide screen and above the actions. */
	summary?: [label: string, value: string | undefined][];
	children: ReactNode;
	/** Returns how to show the result, from this form or once the person is elsewhere. */
	submit(report: Report, signal: AbortSignal): Promise<(away: boolean) => void>;
}) {
	const t = useT();
	const kind = useContext(CreateKindContext);
	const [sending, setSending] = useState(false);
	const [error, setError] = useState<string>();
	const form = useRef<HTMLFormElement>(null);
	const markSending = useMarkSending();

	/** Leaving the page does not stop it: the toast goes on and leads to the result. */
	const run = (here: () => boolean) =>
		track(
			{
				icon: kinds.find((item) => item.kind === kind)?.icon,
				title: t(words[work].title, { name }),
				done: t(words[work].done, { name }),
				failed: t(words[work].failed, { name }),
				open: (show) =>
					here() ? undefined : { label: t("Open"), run: () => show(true) },
				retry: () => void run(() => false).catch(() => {}),
				inline: here,
			},
			submit,
		).then((show) => {
			announceCreated();
			return show;
		});

	const send = async (event: FormEvent) => {
		event.preventDefault();
		if (sending) return;
		// Another kind may be shown in its place, over the same page.
		const here = () => !!form.current && !form.current.closest("[hidden]");
		setError(undefined);
		// The blocker must know before the navigation to the new item starts.
		flushSync(() => {
			setSending(true);
			markSending(true);
		});
		try {
			const show = await run(here);
			if (here()) show(false);
		} catch (cause) {
			if (here()) {
				markSending(false);
				if (!(cause instanceof Cancelled))
					setError(cause instanceof Error ? cause.message : String(cause));
			}
		}
		setSending(false);
	};

	const { icon: Icon, label: kindLabel } =
		kinds.find((item) => item.kind === kind) ?? kinds[0];

	return (
		<form
			ref={form}
			className="create-form"
			onSubmit={send}
			// The message is shown in the page instead of a browser bubble.
			onInvalid={(event) => {
				event.preventDefault();
				const field = event.target as HTMLInputElement;
				if (
					field !==
					event.currentTarget.querySelector("input:invalid, textarea:invalid")
				)
					return;
				const label = document.getElementById(
					field.getAttribute("aria-labelledby") ?? "",
				)?.textContent;
				const requiredMessage = field.dataset.requiredMessage;
				const message = field.validity.valueMissing
					? t(requiredMessage ?? "Required")
					: (field.dataset.hint ?? field.validationMessage);
				setError(
					requiredMessage || !label
						? message
						: t("{label}: {message}", { label: label, message: message }),
				);
				requestAnimationFrame(() => field.focus());
			}}
		>
			<fieldset disabled={sending} className="create-fields">
				{children}
			</fieldset>
			<aside className="create-summary">
				<div className="form-heading">
					<h2>{t("Summary")}</h2>
				</div>
				<div className="create-subject">
					<span className="create-subject-mark">{logo ?? <Icon />}</span>
					<span className="min-w-0">
						<strong className="block truncate" title={name}>
							{name || t("No name yet")}
						</strong>
						<span className="block truncate text-[13px] text-muted-foreground">
							{t(kindLabel)}
						</span>
					</span>
				</div>
				<dl>
					{summary.map(([label, value]) => (
						<div key={label}>
							<dt>{t(label)}</dt>
							<dd title={value}>{value || t("None")}</dd>
						</div>
					))}
				</dl>
				<div className="create-actions">
					<button type="button" onClick={cancelCreate} className="control">
						{sending ? t("Close") : t("Cancel")}
					</button>
					<button
						type="submit"
						disabled={sending}
						aria-busy={sending}
						className="primary"
					>
						<BusyLabel busy={sending}>{t(action)}</BusyLabel>
					</button>
				</div>
				{/* Last, so that a message never moves the buttons. */}
				{error && (
					<p role="alert" ref={reveal} className="break-words text-destructive">
						{error}
					</p>
				)}
			</aside>
		</form>
	);
}
