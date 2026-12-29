// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Spinner } from "@hyecompany/vem-ui";
import {
	type ComponentProps,
	createContext,
	type FormEvent,
	type ReactNode,
	useContext,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { ExpandIcon } from "@/layout/icons";
import { useProjectScope } from "../../shared/state/src/index.ts";
import { type Progress, path, type Report, useList } from "./api.ts";
import { closeCreate } from "./store.ts";

/** Keeps the options of a select out of its accessible name. */
const LabelId = createContext<string | undefined>(undefined);

export function Field({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	const id = useId();
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: the control is the child.
		<label className="block min-w-0">
			<span id={id} className="mb-1.5 block text-[13px] text-muted-foreground">
				{label}
			</span>
			<LabelId value={id}>{children}</LabelId>
		</label>
	);
}

export const Input = (props: ComponentProps<"input">) => (
	<input
		autoComplete="off"
		spellCheck={false}
		aria-labelledby={useContext(LabelId)}
		{...props}
		className="input"
	/>
);

export const Select = (props: ComponentProps<"select">) => (
	<select
		aria-labelledby={useContext(LabelId)}
		{...props}
		className="input cursor-pointer"
	/>
);

export const TextArea = (props: ComponentProps<"textarea">) => (
	<textarea
		spellCheck={false}
		rows={6}
		aria-labelledby={useContext(LabelId)}
		{...props}
		className="input h-auto py-2 font-mono text-[13px]"
	/>
);

export function Check({
	label,
	...props
}: ComponentProps<"input"> & { label: string }) {
	return (
		<label className="flex cursor-pointer items-center gap-2.5 py-1 pointer-coarse:min-h-11">
			<input
				type="checkbox"
				{...props}
				className="size-4 cursor-pointer accent-primary"
			/>
			{label}
		</label>
	);
}

export const Row = ({ children }: { children: ReactNode }) => (
	<div className="grid grid-cols-2 gap-3">{children}</div>
);

export function Advanced({ children }: { children: ReactNode }) {
	return (
		<details className="group/advanced">
			<summary className="row -mx-2 flex h-8 w-fit list-none items-center gap-1.5 px-2 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
				<ExpandIcon className="size-4 transition-transform duration-150 group-open/advanced:rotate-90" />
				Advanced
			</summary>
			<div className="space-y-4 pt-3">{children}</div>
		</details>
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
			<Field label="Project">
				<Select
					value={project}
					onChange={(event) => setProject(event.target.value)}
				>
					{data.map(({ name }) => (
						<option key={name}>{name}</option>
					))}
				</Select>
			</Field>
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
	children,
	submit,
}: {
	action?: string;
	children: ReactNode;
	/** Returns what to do next, which runs only if the panel is still open. */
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

	return (
		<form
			onSubmit={send}
			// A hidden invalid field cannot be shown by the browser.
			onInvalidCapture={(event) => {
				const details = (event.target as HTMLElement).closest("details");
				if (details) details.open = true;
			}}
			className="flex min-h-0 flex-1 flex-col text-sm"
		>
			<fieldset
				disabled={!!progress}
				className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4"
			>
				{children}
			</fieldset>
			<div className="space-y-3 border-t p-4">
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
							<progress
								aria-label="Progress"
								max={100}
								value={progress.percent}
								className="progress"
							/>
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
		</form>
	);
}
