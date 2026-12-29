// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useState } from "react";
import { message } from "@/instance/api";
import { Failure, Lines } from "@/instance/ui";
import { useLoad } from "@/instance/use-load";
import { type Config, put, readTagged } from "./api.ts";
import type { KeyInfo } from "./keys.ts";
import { ConfigEditor } from "./parts.tsx";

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
	const [draft, setDraft] = useState(data);
	const [dirty, setDirty] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string>();
	const change: Change<T> = (next) => {
		setDraft((current) => ({ ...current, ...next }));
		setDirty(true);
	};
	const fields = draft as { description?: string; config?: Config };
	const save = async () => {
		setSaving(true);
		setError(undefined);
		try {
			const body = Object.fromEntries(
				props.writable.map((key) => [key, draft[key]]),
			);
			await put(props.url, body, etag);
			onDone();
		} catch (cause) {
			setError(message(cause));
			setSaving(false);
		}
	};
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
					<span className="mb-1 block text-[13px] text-muted-foreground">
						Description
					</span>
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
			<div className="flex items-center justify-end gap-2">
				<output className="mr-auto text-muted-foreground">
					{saved && !dirty && "Saved"}
				</output>
				<button type="button" className="control" onClick={onReload}>
					Reload
				</button>
				<button
					type="submit"
					className="control primary disabled:opacity-40"
					disabled={!dirty || saving}
				>
					{saving ? "Saving" : "Save"}
				</button>
			</div>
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
