// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useEffect, useState } from "react";
import { formatDateTime, useT } from "@/i18n";
import { message } from "@/instance/api";
import { Failure } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { Copy, Glyph } from "@/layout/controls";
import { BusyLabel } from "@/layout/spinner";
import {
	acknowledgeWarning,
	cancelOperation,
	type Operation,
	patchWarning,
	type Requestor,
	readOperation,
	readWarning,
} from "./api.ts";
import { type Entry, targets } from "./entries.ts";
import { EntityLink, formatDuration } from "./parts.tsx";
import { actor, Sentence } from "./sentence.tsx";
import { Node, tone, useStateText } from "./state.tsx";

type Of<Kind> = Extract<Entry, { kind: Kind }>;

const when = (time: number | string) =>
	formatDateTime(time, { dateStyle: "medium", timeStyle: "medium" });

/** Incus reports progress as text such as "rootfs: 45% (12MB/s)". */
export function progress({ metadata }: Operation): string | undefined {
	const entry = Object.entries(metadata ?? {}).find(
		([key, value]) => key.endsWith("_progress") && typeof value === "string",
	);
	return entry?.[1] as string | undefined;
}

export function Progress({ operation }: { operation: Operation }) {
	const text = progress(operation);
	if (!text) return null;
	const percent = text.match(/(\d+)%/)?.[1];
	return (
		<span className="mt-1.5 block">
			<span className="block text-[13px] text-muted-foreground tabular-nums">
				{text}
			</span>
			{percent && (
				<span
					role="progressbar"
					aria-label={operation.description}
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={Number(percent)}
					className="mt-1 block h-1 max-w-48 overflow-hidden rounded-full bg-(--track)"
				>
					<span
						className="block h-full rounded-full bg-(--primary) transition-[width] duration-300 ease-(--ease) motion-reduce:transition-none"
						style={{ width: `${percent}%` }}
					/>
				</span>
			)}
		</span>
	);
}

export function useNow(active: boolean) {
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		if (!active) return;
		setNow(Date.now());
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, [active]);
	return now;
}

function Rows({ rows }: { rows: [label: string, value: ReactNode][] }) {
	return (
		<dl className="timeline-rows">
			{rows.map(
				([label, value]) =>
					value !== undefined &&
					value !== false && (
						<div key={label}>
							<dt>{label}</dt>
							<dd>{value}</dd>
						</div>
					),
			)}
		</dl>
	);
}

/** What happened in order, as a small line of its own. */
function Steps({
	steps,
}: {
	steps: { key: string; tone?: string; time?: number; content: ReactNode }[];
}) {
	return (
		<ol className="timeline-steps">
			{steps.map(({ key, tone, time, content }) => (
				<li key={key}>
					<span
						className="timeline-point"
						data-tone={tone}
						aria-hidden="true"
					/>
					<span className="min-w-0 flex-1 break-words">{content}</span>
					{time !== undefined && (
						<time
							dateTime={new Date(time).toISOString()}
							className="timeline-time"
						>
							{formatDateTime(time, { timeStyle: "medium" })}
						</time>
					)}
				</li>
			))}
		</ol>
	);
}

function Technical({ children, raw }: { children?: ReactNode; raw: unknown }) {
	const t = useT();
	return (
		<details className="timeline-technical">
			<summary>
				{t("Technical details")}
				<Glyph name="next" />
			</summary>
			<div className="mt-2 space-y-3">
				{children}
				<pre className="log max-h-80">{JSON.stringify(raw, null, 2)}</pre>
			</div>
		</details>
	);
}

/** Who and from where, said only as far as Incus said it. */
function who(
	t: ReturnType<typeof useT>,
	requestor: Requestor | undefined,
	names: Record<string, string>,
	deduced = false,
): [string, ReactNode][] {
	const name = actor(requestor, names);
	return [
		[
			t("By"),
			name ? (
				<>
					{name}
					{requestor?.protocol && (
						<span className="text-muted-foreground">
							{" "}
							({requestor.protocol})
						</span>
					)}
					{deduced && (
						<span className="mt-0.5 block text-[13px] text-muted-foreground">
							{t(
								"Deduced from an event recorded on the same object at that moment, as is the address.",
							)}
						</span>
					)}
				</>
			) : (
				<span key="unknown" className="text-muted-foreground">
					{t("Incus did not say")}
				</span>
			),
		],
		[
			t("From"),
			requestor?.address ? (
				<Copy key="from" value={requestor.address} />
			) : undefined,
		],
	];
}

const links = (paths: string[]) =>
	paths.length ? (
		<span className="flex flex-wrap gap-2">
			{paths.map((path) => (
				<EntityLink key={path} path={path} />
			))}
		</span>
	) : undefined;

export function CancelButton({
	operation,
	onChanged,
	onError,
}: {
	operation: Operation;
	onChanged(): void;
	onError(message: string | undefined): void;
}) {
	const t = useT();
	const [busy, setBusy] = useState(false);
	return (
		<button
			type="button"
			className="control pointer-coarse:h-11 disabled:opacity-50"
			aria-label={t("Cancel {description}", {
				description: operation.description,
			})}
			disabled={busy}
			aria-busy={busy}
			onClick={async () => {
				setBusy(true);
				onError(undefined);
				try {
					await cancelOperation(operation.id);
					onChanged();
				} catch (cause) {
					onError(message(cause));
				}
				setBusy(false);
			}}
		>
			<BusyLabel busy={busy}>{t("Cancel")}</BusyLabel>
		</button>
	);
}

function OperationBody({
	entry,
	names,
	onChanged,
}: {
	entry: Of<"operation">;
	names: Record<string, string>;
	onChanged(): void;
}) {
	const t = useT();
	const stateText = useStateText();
	const running = entry.state === "running";
	const [fresh, setFresh] = useState<Operation>();
	const [failure, setFailure] = useState<string>();
	const { id, updated_at } = entry.operation;
	// Incus forgets a finished operation within seconds, so only a running one is asked for.
	// biome-ignore lint/correctness/useExhaustiveDependencies: Each update asks again.
	useEffect(() => {
		if (!running) return;
		const abort = new AbortController();
		readOperation(id, abort.signal).then(setFresh, () => {});
		return () => abort.abort();
	}, [id, running, updated_at]);
	const operation = running
		? { ...entry.operation, ...fresh }
		: entry.operation;
	const now = useNow(running);
	const end = running ? now : Date.parse(operation.updated_at);
	return (
		<>
			{running && operation.may_cancel && (
				<CancelButton
					operation={operation}
					onChanged={onChanged}
					onError={setFailure}
				/>
			)}
			{failure && <Failure>{failure}</Failure>}
			{entry.state === "failed" && operation.err && (
				<p role="alert" className="timeline-error">
					{operation.err}
				</p>
			)}
			<Steps
				steps={[
					{
						key: "start",
						time: Date.parse(operation.created_at),
						content: t("Started"),
					},
					...[...entry.events]
						.sort((a, b) => a.time - b.time)
						.map((event) => ({
							key: `event:${event.id}`,
							time: event.time,
							content: (
								<span className="timeline-sentence">
									<Sentence
										entry={{
											kind: "change",
											key: `change:${event.id}`,
											time: event.time,
											state: "done",
											event,
										}}
										names={names}
									/>
								</span>
							),
						})),
					{
						key: "end",
						tone: tone(entry),
						time: running ? undefined : end,
						content: (
							<>
								{stateText(entry)}
								{running && <Progress operation={operation} />}
							</>
						),
					},
				]}
			/>
			<Rows
				rows={[
					...who(t, entry.requestor, names, true),
					[
						t("Duration"),
						formatDuration(end - Date.parse(operation.created_at)),
					],
					[t("Targets"), links(targets(operation))],
					[t("Project"), operation.project],
					[t("Location"), operation.location || undefined],
				]}
			/>
			<Technical
				raw={{
					operation,
					events: entry.events.map(({ raw }) => raw),
				}}
			>
				<Rows
					rows={[
						["ID", <Copy key="id" value={operation.id} mono />],
						[t("Description"), operation.description],
						[t("Class"), operation.class],
					]}
				/>
			</Technical>
		</>
	);
}

function WarningBody({
	entry,
	onChanged,
	onDelete,
}: {
	entry: Of<"warning">;
	onChanged(): void;
	onDelete(): void;
}) {
	const t = useT();
	const { uuid } = entry.warning;
	const { data, error, refresh } = useLoad(`/1.0/warnings/${uuid}`, (signal) =>
		readWarning(uuid, signal),
	);
	const warning = data ?? entry.warning;
	const [busy, setBusy] = useState<string>();
	const [failure, setFailure] = useState<string>();
	const apply = async (status: string, action: () => Promise<void>) => {
		setBusy(status);
		setFailure(undefined);
		try {
			await action();
			refresh();
			onChanged();
		} catch (cause) {
			setFailure(message(cause));
		}
		setBusy(undefined);
	};
	const button = (status: string, label: string, run: () => Promise<void>) =>
		warning.status !== status && (
			<button
				type="button"
				className="control pointer-coarse:h-11 disabled:opacity-50"
				disabled={!!busy}
				aria-busy={busy === status}
				onClick={() => void apply(status, run)}
			>
				<BusyLabel busy={busy === status}>{label}</BusyLabel>
			</button>
		);
	return (
		<>
			<div className="flex flex-wrap gap-2">
				{button("acknowledged", t("Acknowledge"), () =>
					acknowledgeWarning(uuid),
				)}
				{button("new", t("Mark as new"), () =>
					patchWarning(uuid, { status: "new" }),
				)}
				<button
					type="button"
					className="control text-destructive! pointer-coarse:h-11"
					onClick={onDelete}
				>
					{t("Delete")}
				</button>
			</div>
			{error && <Failure>{error}</Failure>}
			{failure && <Failure>{failure}</Failure>}
			{warning.last_message && (
				<p className="timeline-message">{warning.last_message}</p>
			)}
			<Rows
				rows={[
					[t("Severity"), t(warning.severity)],
					[t("Entity"), links(warning.entity_url ? [warning.entity_url] : [])],
					[t("First seen"), when(warning.first_seen_at)],
					[t("Last seen"), when(warning.last_seen_at)],
					[t("Count"), warning.count],
					[t("Project"), warning.project || undefined],
					[t("Location"), warning.location || undefined],
				]}
			/>
			<Technical raw={warning}>
				<Rows rows={[["UUID", <Copy key="id" value={uuid} mono />]]} />
			</Technical>
		</>
	);
}

/** Everything known about one entry. */
export function EntryDetail({
	entry,
	names,
	onChanged,
	onDelete,
}: {
	entry: Entry;
	names: Record<string, string>;
	onChanged(): void;
	onDelete(): void;
}) {
	const t = useT();
	const stateText = useStateText();
	return (
		<div className="space-y-6 text-sm">
			<div className="flex items-start gap-4">
				<Node entry={entry} large />
				<div className="min-w-0 flex-1">
					<h3 className="timeline-sentence text-base leading-6">
						<Sentence entry={entry} names={names} />
					</h3>
					<p className="timeline-meta mt-1">
						<span className="timeline-state" data-tone={tone(entry)}>
							{stateText(entry)}
						</span>
						<time dateTime={new Date(entry.time).toISOString()}>
							{when(entry.time)}
						</time>
					</p>
				</div>
			</div>
			{entry.kind === "operation" && (
				<OperationBody
					key={entry.key}
					entry={entry}
					names={names}
					onChanged={onChanged}
				/>
			)}
			{entry.kind === "warning" && (
				<WarningBody
					key={entry.key}
					entry={entry}
					onChanged={onChanged}
					onDelete={onDelete}
				/>
			)}
			{entry.kind === "change" && (
				<>
					<Rows
						rows={[
							...who(t, entry.event.requestor, names),
							[
								t("Object"),
								entry.event.source ? links([entry.event.source]) : undefined,
							],
							[t("Project"), entry.project],
						]}
					/>
					<Technical raw={entry.event.raw}>
						<Rows rows={[[t("Action"), entry.event.message]]} />
					</Technical>
				</>
			)}
			{entry.kind === "log" && (
				<>
					<Rows
						rows={[
							[t("Level"), entry.event.level],
							[t("Context"), entry.event.source || undefined],
						]}
					/>
					<Technical raw={entry.event.raw} />
				</>
			)}
		</div>
	);
}
