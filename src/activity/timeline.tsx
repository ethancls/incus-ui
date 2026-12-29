// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type KeyboardEvent, useId } from "react";
import { formatDate, formatDateTime, useT } from "@/i18n";
import { Checkbox } from "@/layout/controls";
import { CancelButton, Progress } from "./detail.tsx";
import { byDay, type Entry } from "./entries.ts";
import { formatDuration } from "./parts.tsx";
import { Sentence } from "./sentence.tsx";
import { Dot, StateLabel } from "./state.tsx";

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

export function Timeline({
	entries,
	names,
	selected,
	onSelect,
	allProjects,
	now,
	chosen,
	onChoose,
	onChanged,
	onError,
}: {
	entries: Entry[];
	names: Record<string, string>;
	selected?: string;
	onSelect(entry: Entry): void;
	allProjects: boolean;
	now: number;
	/** Warnings ticked for a bulk action; absent where none can be ticked. */
	chosen?: ReadonlySet<string>;
	onChoose(uuid: string, on: boolean): void;
	onChanged(): void;
	onError(message: string | undefined): void;
}) {
	const t = useT();
	const prefix = useId();
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: Arrows are an extra; each entry is a button.
		<div onKeyDown={step}>
			{byDay(entries).map(({ day, entries }) => (
				<section key={day} aria-labelledby={`${prefix}${day}`}>
					<h2 id={`${prefix}${day}`} className="timeline-day">
						{dayName(t, day)}
					</h2>
					<ol>
						{entries.map((entry) => {
							const id = `${prefix}${entry.key}`;
							const operation =
								entry.kind === "operation" ? entry.operation : undefined;
							const running = entry.state === "running";
							return (
								<li
									key={entry.key}
									className="timeline-entry"
									data-selected={selected === entry.key || undefined}
									data-failed={entry.state === "failed" || undefined}
								>
									<Dot entry={entry} />
									<div className="min-w-0 flex-1">
										<button
											type="button"
											className="timeline-select"
											aria-labelledby={id}
											aria-current={selected === entry.key || undefined}
											onClick={() => onSelect(entry)}
										/>
										<p id={id} className="timeline-sentence">
											<Sentence entry={entry} names={names} />
										</p>
										<p className="timeline-meta">
											<time
												dateTime={new Date(entry.time).toISOString()}
												className="tabular-nums"
											>
												{formatDateTime(entry.time, {
													hour: "2-digit",
													minute: "2-digit",
													second: "2-digit",
												})}
											</time>
											<StateLabel entry={entry} />
											{operation && (
												<span className="tabular-nums">
													{formatDuration(
														(running ? now : Date.parse(operation.updated_at)) -
															entry.time,
													)}
												</span>
											)}
											{allProjects && entry.project && (
												<span>{entry.project}</span>
											)}
										</p>
										{entry.state === "failed" && operation?.err && (
											<p className="timeline-error line-clamp-2">
												{operation.err}
											</p>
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
						})}
					</ol>
				</section>
			))}
		</div>
	);
}
