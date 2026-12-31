// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type KeyboardEvent, type ReactNode, useId, useState } from "react";
import { formatDate, formatDateTime, useT } from "@/i18n";
import { Checkbox } from "@/layout/controls";
import { CancelButton, Progress } from "./detail.tsx";
import { byDay, type Entry, stackRoutine } from "./entries.ts";
import { formatDuration } from "./parts.tsx";
import { Sentence } from "./sentence.tsx";
import { Node, tone, useStateText } from "./state.tsx";

function dayName(t: ReturnType<typeof useT>, day: number) {
	const today = new Date().setHours(0, 0, 0, 0);
	if (day === today) return t("Today");
	if (day === new Date(today).setDate(new Date(today).getDate() - 1))
		return t("Yesterday");
	return formatDate(day, { weekday: "long", day: "numeric", month: "long" });
}

/** Up and down move between entries and open them. */
function step(event: KeyboardEvent<HTMLDivElement>) {
	if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
	const buttons = [
		...event.currentTarget.querySelectorAll<HTMLButtonElement>(
			".timeline-select",
		),
	];
	const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
	const next = buttons[at + (event.key === "ArrowDown" ? 1 : -1)];
	if (at < 0 || !next) return;
	event.preventDefault();
	next.focus();
	next.click();
}

function Time({ entry, className }: { entry: Entry; className: string }) {
	return (
		<time
			dateTime={new Date(entry.time).toISOString()}
			title={formatDateTime(entry.time, {
				dateStyle: "medium",
				timeStyle: "medium",
			})}
			className={`tabular-nums ${className}`}
		>
			{formatDateTime(entry.time, {
				hour: "2-digit",
				minute: "2-digit",
				// Logs come by the dozen in a minute.
				...(entry.kind === "log" && { second: "2-digit" }),
			})}
		</time>
	);
}

interface RowActions {
	names: Record<string, string>;
	onSelect(entry: Entry): void;
	allProjects: boolean;
	now: number;
	/** Warnings ticked for a bulk action; absent where none can be ticked. */
	chosen?: ReadonlySet<string>;
	onChoose(uuid: string, on: boolean): void;
	onChanged(): void;
	onError(message: string | undefined): void;
}

function Row({
	entry,
	selected,
	nested = false,
	more,
	names,
	onSelect,
	allProjects,
	now,
	chosen,
	onChoose,
	onChanged,
	onError,
}: RowActions & {
	entry: Entry;
	selected: boolean;
	/** Part of an opened stack: a plain dot on the line. */
	nested?: boolean;
	/** Opens the rest of the stack. */
	more?: ReactNode;
}) {
	const t = useT();
	const id = useId();
	const stateText = useStateText();
	const operation = entry.kind === "operation" ? entry.operation : undefined;
	const running = entry.state === "running";
	const lasted =
		operation &&
		(running ? now : Date.parse(operation.updated_at)) - entry.time;
	return (
		<li
			className="timeline-entry"
			data-selected={selected || undefined}
			data-nested={nested || undefined}
		>
			{nested ? (
				<span className="timeline-point" aria-hidden="true" />
			) : (
				<Node entry={entry} />
			)}
			<div className="min-w-0 flex-1">
				<button
					type="button"
					className="timeline-select"
					aria-labelledby={id}
					aria-current={selected || undefined}
					onClick={() => onSelect(entry)}
				/>
				<div className="flex items-baseline gap-2">
					<p
						id={id}
						className={`timeline-sentence ${entry.kind === "log" ? "line-clamp-2" : ""}`}
					>
						<Sentence entry={entry} names={names} />
					</p>
					{more}
				</div>
				{!nested && (
					<p className="timeline-meta">
						<Time entry={entry} className="sm:hidden" />
						<span className="timeline-state" data-tone={tone(entry)}>
							{stateText(entry)}
						</span>
						{entry.kind === "warning" && (
							<span>{t(entry.warning.severity)}</span>
						)}
						{lasted !== undefined && lasted >= 1000 && (
							<span className="tabular-nums">{formatDuration(lasted)}</span>
						)}
						{allProjects && entry.project && <span>{entry.project}</span>}
					</p>
				)}
				{entry.state === "failed" && operation?.err && (
					<p className="timeline-error line-clamp-2">{operation.err}</p>
				)}
				{running && operation && <Progress operation={operation} />}
			</div>
			{running && operation?.may_cancel && (
				<div className="relative z-10 shrink-0 self-center">
					<CancelButton
						operation={operation}
						onChanged={onChanged}
						onError={onError}
					/>
				</div>
			)}
			<Time
				entry={entry}
				className={`timeline-time ${nested ? "" : "max-sm:hidden"}`}
			/>
			{chosen && entry.kind === "warning" && (
				<div className="relative z-10 shrink-0 self-center">
					<Checkbox
						hideLabel
						label={t("Select {name}", { name: entry.warning.type })}
						checked={chosen.has(entry.warning.uuid)}
						onChange={(on) => onChoose(entry.warning.uuid, on)}
					/>
				</div>
			)}
		</li>
	);
}

export function Timeline({
	entries,
	selected,
	end,
	...actions
}: RowActions & {
	entries: Entry[];
	selected?: string;
	/** Where the line stops, and why. */
	end?: ReactNode;
}) {
	const t = useT();
	const prefix = useId();
	const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
	const toggle = (key: string) => {
		const next = new Set(open);
		if (!next.delete(key)) next.add(key);
		setOpen(next);
	};
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: Arrows are an extra; each entry is a button.
		<div onKeyDown={step} className="timeline">
			{byDay(entries).map(({ day, entries }) => {
				const failed = entries.filter(({ state }) => state === "failed").length;
				return (
					<section key={day} aria-labelledby={`${prefix}${day}`}>
						<div className="timeline-day">
							<span className="timeline-point" aria-hidden="true" />
							<h2 id={`${prefix}${day}`}>{dayName(t, day)}</h2>
							{failed > 0 && (
								<span className="text-[13px] leading-5 text-destructive tabular-nums">
									{t("{count} failed", { count: failed })}
								</span>
							)}
						</div>
						<ol>
							{stackRoutine(entries).map((stack) => {
								const [first, ...rest] = stack as [Entry, ...Entry[]];
								// The oldest stays put while newer ones join the stack.
								const key = (stack.at(-1) ?? first).key;
								const opened = open.has(key);
								const holds = (entry: Entry) => entry.key === selected;
								return [
									<Row
										key={rest.length ? `stack:${key}` : key}
										entry={first}
										selected={opened ? holds(first) : stack.some(holds)}
										more={
											rest.length > 0 && (
												<button
													type="button"
													className="timeline-more"
													aria-expanded={opened}
													aria-label={t("{count} more", {
														count: rest.length,
													})}
													onClick={() => toggle(key)}
												>
													{opened ? "−" : "+"}
													{rest.length}
												</button>
											)
										}
										{...actions}
									/>,
									...(opened
										? rest.map((entry) => (
												<Row
													key={entry.key}
													entry={entry}
													selected={holds(entry)}
													nested
													{...actions}
												/>
											))
										: []),
								];
							})}
						</ol>
					</section>
				);
			})}
			<div className="timeline-end">
				<span className="timeline-point" aria-hidden="true" />
				{end}
			</div>
		</div>
	);
}

/** The shape of the timeline while its first entries are read. */
export function TimelineSkeleton() {
	const t = useT();
	return (
		<output aria-label={t("Loading")} className="timeline block">
			<span className="timeline-day">
				<span className="timeline-point" />
				<span className="h-4 w-20 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
			</span>
			{["w-3/5", "w-2/5", "w-1/2", "w-1/3", "w-1/4"].map((width) => (
				<span
					key={width}
					className="timeline-entry animate-pulse motion-reduce:animate-none"
				>
					<span className="timeline-node" />
					<span className="flex-1 space-y-2 py-0.5">
						<span className={`block h-4 rounded-md bg-muted ${width}`} />
						<span className="block h-3 w-24 rounded-md bg-muted" />
					</span>
				</span>
			))}
		</output>
	);
}
