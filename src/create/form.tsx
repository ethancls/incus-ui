// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Spinner } from "@hyecompany/vem-ui";
import {
	type ComponentProps,
	createContext,
	type DragEvent,
	type FormEvent,
	type ReactNode,
	useContext,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { Glyph, Select } from "@/layout/controls";
import { UploadIcon } from "@/layout/icons";
import { formatBytes } from "@/monitoring/format";
import { useProjectScope } from "../../shared/state/src/index.ts";
import { type Progress, path, type Report, useList } from "./api.ts";
import { closeCreate } from "./store.ts";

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
		<div className="mb-1 flex h-5 items-center gap-1.5 text-[13px] text-muted-foreground">
			{/* biome-ignore lint/a11y/noLabelWithoutControl: htmlFor comes with the props. */}
			<label {...props}>{children}</label>
			{info}
		</div>
	);
}

export function Field({
	label,
	info,
	children,
}: {
	label: string;
	info?: ReactNode;
	children: ReactNode;
}) {
	const id = useId();
	return (
		<div className="min-w-0">
			<Label id={`${id}-label`} htmlFor={id} info={info}>
				{label}
			</Label>
			<FieldId value={id}>{children}</FieldId>
		</div>
	);
}

/** A select with its visible label; a plain list of names is enough. */
export function Choose({
	label,
	info,
	options,
	...props
}: Omit<ComponentProps<typeof Select>, "options"> & {
	info?: ReactNode;
	options: ComponentProps<typeof Select>["options"] | string[] | undefined;
}) {
	return (
		<div className="min-w-0">
			<Label info={info}>{label}</Label>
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

/** A text field for numbers: no spinners, and a comma works as a decimal point. */
export function NumberInput({
	decimal = false,
	onValue,
	...props
}: ComponentProps<"input"> & {
	decimal?: boolean;
	onValue(value: string): void;
}) {
	return (
		<Input
			inputMode={decimal ? "decimal" : "numeric"}
			pattern={decimal ? "[0-9]*[.]?[0-9]+" : "[1-9][0-9]*"}
			data-hint={decimal ? "A number" : "A whole number"}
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
	accept,
	file,
	onFile,
}: {
	label: string;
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
			className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-4 text-center transition-colors duration-150 hover:border-primary hover:bg-primary/5 has-focus-visible:ring-2 has-focus-visible:ring-ring/60 data-over:border-primary data-over:bg-primary/5"
		>
			<UploadIcon className="size-5 text-primary" />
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

export const Row = ({ children }: { children: ReactNode }) => (
	<div className="grid grid-cols-2 gap-3">{children}</div>
);

export function Advanced({ children }: { children: ReactNode }) {
	const [open, setOpen] = useState(false);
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
				Advanced
			</button>
			<div id={id} hidden={!open} className="space-y-4 pt-3">
				{children}
			</div>
		</div>
	);
}

/** Project of the new item, starting from the one being looked at. */
export function useProject() {
	const { scope } = useProjectScope();
	const [project, setProject] = useState(scope.project ?? "default");
	const { data } = useList<{ name: string }>(
		path(["projects"], { recursion: "1" }),
	);
	const field =
		data && data.length > 1 ? (
			<Choose
				label="Project"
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

export function Form({
	action = "Create",
	aside,
	children,
	submit,
}: {
	action?: string;
	/** A summary shown beside the fields on a wide screen, above the actions. */
	aside?: ReactNode;
	children: ReactNode;
	/** Returns what to do next, which runs only if the window is still open. */
	submit(report: Report, signal: AbortSignal): Promise<() => void>;
}) {
	const [progress, setProgress] = useState<Progress>();
	const [error, setError] = useState<string>();
	const abort = useRef<AbortController>(null);
	useEffect(() => () => abort.current?.abort(), []);

	const send = async (event: FormEvent) => {
		event.preventDefault();
		if (progress) return;
		const controller = new AbortController();
		abort.current = controller;
		setError(undefined);
		setProgress({ label: "Sending" });
		try {
			const done = await submit(setProgress, controller.signal);
			if (!controller.signal.aborted) done();
		} catch (cause) {
			if (controller.signal.aborted) return;
			setError(cause instanceof Error ? cause.message : String(cause));
		}
		setProgress(undefined);
	};

	const actions = (
		<div className="space-y-3">
			{error && (
				<p role="alert" className="break-words text-destructive">
					{error}
				</p>
			)}
			{progress && (
				<div aria-live="polite" className="space-y-2">
					<p className="flex items-center gap-2 text-[13px] text-muted-foreground">
						{progress.percent === undefined && <Spinner />}
						<span className="truncate tabular-nums">{progress.label}</span>
					</p>
					{progress.percent !== undefined && (
						<div
							role="progressbar"
							aria-label="Progress"
							aria-valuemin={0}
							aria-valuemax={100}
							aria-valuenow={progress.percent}
							className="h-1.5 overflow-hidden rounded-full bg-(--track)"
						>
							<div
								className="h-full rounded-full bg-primary transition-[width] duration-300 ease-(--ease)"
								style={{ width: `${progress.percent}%` }}
							/>
						</div>
					)}
				</div>
			)}
			<div className="flex justify-end gap-2">
				<button type="button" onClick={closeCreate} className="control">
					{progress ? "Close" : "Cancel"}
				</button>
				<button type="submit" disabled={!!progress} className="primary">
					{action}
				</button>
			</div>
		</div>
	);
	const fields = (
		<fieldset disabled={!!progress} className="min-w-0 space-y-4">
			{children}
		</fieldset>
	);
	// Stays in reach at the bottom of the window while the fields scroll.
	const bar = "sticky -bottom-6 z-10 -mx-6 -mb-6 border-t bg-popover px-6 py-4";

	return (
		<form
			onSubmit={send}
			// The message is shown in the window instead of a browser bubble.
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
				const message = field.validity.valueMissing
					? "required"
					: (field.dataset.hint ?? field.validationMessage);
				setError(label ? `${label}: ${message}` : message);
				requestAnimationFrame(() => field.focus());
			}}
		>
			{aside ? (
				<div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_16rem]">
					{fields}
					<div
						className={`${bar} space-y-4 md:top-0 md:bottom-auto md:m-0 md:self-start md:border-t-0 md:border-l md:py-0 md:pr-0`}
					>
						<div className="max-md:hidden">{aside}</div>
						{actions}
					</div>
				</div>
			) : (
				<div className="space-y-6">
					{fields}
					<div className={bar}>{actions}</div>
				</div>
			)}
		</form>
	);
}
