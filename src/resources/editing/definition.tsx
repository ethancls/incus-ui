// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useState } from "react";
import { useT } from "@/i18n";
import { message } from "@/instance/api";
import { useLoad } from "@/instance/use-load";
import { useDrawerGuard } from "@/layout/controls";
import { UnsavedGuard } from "@/layout/unsaved";
import { type Config, put, readTagged } from "./api.ts";
import type { KeyInfo } from "./keys.ts";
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
			const body = Object.fromEntries(
				props.writable.map((key) => [key, draft[key]]),
			);
			await put(props.url, body, etag);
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
	return (
		<form
			className="space-y-6"
			onSubmit={(event) => {
				event.preventDefault();
				void save();
			}}
		>
			{props.description !== false && (
				<label className="block">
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
			{props.children?.(draft, change)}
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
				<div className="sticky -bottom-6 flex justify-end gap-2 bg-(--surface,var(--background)) py-3">
					<button type="button" className="control" onClick={onReload}>
						{t("Discard")}
					</button>
					<button
						type="submit"
						className="control primary disabled:opacity-40"
						disabled={saving}
					>
						{saving ? t("Saving") : t("Save")}
					</button>
				</div>
			) : (
				saved && (
					<output className="block text-muted-foreground">{t("Saved")}</output>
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
