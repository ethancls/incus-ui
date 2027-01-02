// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useRef, useState } from "react";
import { useT } from "@/i18n";
import { message } from "@/instance/api";
import { useLoad } from "@/instance/use-load";
import { useDrawerGuard } from "@/layout/controls";
import { CheckMarkIcon } from "@/layout/icons";
import { Row } from "@/layout/pairs";
import { Fields, useReadOnly } from "@/layout/read-only";
import { SaveKey, useSaveShortcut } from "@/layout/shortcut";
import { BusyLabel } from "@/layout/spinner";
import { UnsavedGuard } from "@/layout/unsaved";
import { type Config, patch, put, readTagged } from "./api.ts";
import type { KeyInfo } from "./keys.ts";
import { partial } from "./partial.ts";
import { ConfigEditor } from "./parts.tsx";
import { Failure, Label, Lines } from "./ui.tsx";

export type Change<T> = (next: Partial<T>) => void;

interface Props<T> {
	url: string;
	/** The fields Incus accepts back. */
	writable: (keyof T & string)[];
	keys?: KeyInfo[];
	hidden?(key: string): boolean;
	description?: boolean;
	config?: boolean;
	/** Sends only what changed; not for zone records and peers, whose PATCH loses config. */
	partial?: boolean;
	onSaved?(): void;
	children?(draft: T, change: Change<T>): ReactNode;
}

function Form<T extends object>({
	data,
	etag,
	onDone,
	onReload,
	saved,
	...props
}: Props<T> & {
	data: T;
	etag: string;
	saved: boolean;
	onDone(): void;
	onReload(): void;
}) {
	const t = useT();
	const [draft, setDraft] = useState(data);
	const [dirty, setDirty] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string>();
	const change: Change<T> = (next) => {
		setDraft((current) => ({ ...current, ...next }));
		setDirty(true);
	};
	const fields = draft as { description?: string; config?: Config };
	const attempt = async () => {
		setSaving(true);
		setError(undefined);
		try {
			const pick = (from: T) =>
				Object.fromEntries(props.writable.map((key) => [key, from[key]]));
			const body = pick(draft);
			const changes = props.partial && partial(pick(data), body);
			await (changes
				? patch(props.url, changes, etag)
				: put(props.url, body, etag));
			onDone();
		} catch (cause) {
			const reason = message(cause);
			setError(reason);
			setSaving(false);
			throw new Error(reason);
		}
	};
	const save = async (): Promise<boolean> => {
		try {
			await attempt();
			return true;
		} catch {
			return false;
		}
	};
	useDrawerGuard(dirty, attempt);
	const form = useRef<HTMLFormElement>(null);
	useSaveShortcut(form, dirty && !saving);
	const readOnly = useReadOnly();
	return (
		<form
			ref={form}
			className="form-page space-y-6"
			onSubmit={(event) => {
				event.preventDefault();
				void save();
			}}
		>
			{props.description !== false && readOnly && fields.description && (
				<dl className="striped -mx-1.5 text-sm sm:-mx-3">
					<Row label={t("Description")}>{fields.description}</Row>
				</dl>
			)}
			{props.description !== false && !readOnly && (
				<label className="field block">
					<Label>{t("Description")}</Label>
					<input
						className="input"
						value={fields.description ?? ""}
						onChange={(event) =>
							change({ description: event.target.value } as never)
						}
					/>
				</label>
			)}
			{props.children && <Fields>{props.children(draft, change)}</Fields>}
			{props.config !== false && (
				<ConfigEditor
					value={(data as { config?: Config }).config}
					keys={props.keys}
					hidden={props.hidden}
					onChange={(config) => change({ config } as never)}
				/>
			)}
			{error && <Failure>{error}</Failure>}
			{dirty ? (
				<div className="enter sticky -bottom-6 flex justify-end gap-2 bg-(--surface,var(--background)) py-3">
					<button type="button" className="control" onClick={onReload}>
						{t("Discard")}
					</button>
					<button
						type="submit"
						className="control primary disabled:opacity-40"
						disabled={saving}
						aria-busy={saving}
					>
						<BusyLabel busy={saving}>{t("Save")}</BusyLabel>
						<SaveKey />
					</button>
				</div>
			) : (
				saved && (
					<output className="enter flex items-center gap-1.5 text-muted-foreground">
						<CheckMarkIcon className="size-4 text-(--positive-text)" />
						{t("Saved")}
					</output>
				)
			)}
			<UnsavedGuard dirty={dirty} onSave={attempt} />
		</form>
	);
}

/** Edits one object with the ETag of exactly what is shown. */
export function Definition<T extends object>(props: Props<T>) {
	const [turn, setTurn] = useState(0);
	const [saved, setSaved] = useState(false);
	const { data, error } = useLoad(`${props.url}#${turn}`, (signal) =>
		readTagged<T>(props.url, signal),
	);
	if (error) return <Failure>{error}</Failure>;
	if (!data) return <Lines />;
	return (
		<Form
			{...props}
			key={turn}
			data={data.data}
			etag={data.etag}
			saved={saved}
			onReload={() => {
				setSaved(false);
				setTurn(turn + 1);
			}}
			onDone={() => {
				setSaved(true);
				setTurn(turn + 1);
				props.onSaved?.();
			}}
		/>
	);
}
