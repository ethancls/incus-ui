// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n";
import { message } from "@/instance/api";
import { useReadOnly } from "@/layout/read-only";
import { BusyLabel } from "@/layout/spinner";
import { UnsavedGuard } from "@/layout/unsaved";
import { post } from "./editing/api.ts";
import { Failure, Label } from "./editing/ui.tsx";

/** The name, edited in place; renaming is a POST and `done` moves the view to it. */
export function Rename({
	url,
	name,
	note,
	done,
}: {
	url: string;
	name: string;
	/** Shown once the name was changed, before it is saved. */
	note?: ReactNode;
	done(next: string): void;
}) {
	const t = useT();
	const [next, setNext] = useState(name);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const [renamed, setRenamed] = useState<string>();
	const moved = useRef(false);
	const changed =
		renamed === undefined && next.trim() !== "" && next.trim() !== name;
	const save = async (move = true): Promise<boolean> => {
		if (!changed) return true;
		setBusy(true);
		setError(undefined);
		try {
			await post(url, { name: next.trim() });
			setBusy(false);
			if (move) setRenamed(next.trim());
			return true;
		} catch (cause) {
			setError(message(cause));
			setBusy(false);
			return false;
		}
	};
	useEffect(() => {
		if (renamed === undefined || moved.current) return;
		moved.current = true;
		done(renamed);
	}, [renamed, done]);
	if (useReadOnly()) return null;
	return (
		<form
			className="form-page space-y-3"
			onSubmit={(event) => {
				event.preventDefault();
				void save();
			}}
		>
			<div className="flex items-end gap-2">
				<label className="field field-name block min-w-0 flex-1">
					<Label>{t("Name")}</Label>
					<input
						className="input"
						spellCheck={false}
						value={next}
						onChange={(event) => setNext(event.target.value)}
					/>
				</label>
				{changed && (
					<button
						type="submit"
						disabled={busy}
						aria-busy={busy}
						className="control primary"
					>
						<BusyLabel busy={busy}>{t("Rename")}</BusyLabel>
					</button>
				)}
			</div>
			{changed && note}
			{error && <Failure>{error}</Failure>}
			<UnsavedGuard dirty={changed} onSave={() => save(false)} />
		</form>
	);
}
