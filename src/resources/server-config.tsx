// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { type FormEvent, useRef, useState } from "react";
import { useT } from "@/i18n";
import { message } from "@/instance/api";
import { ConfirmDialog, Glyph } from "@/layout/controls";
import { SaveKey, useSaveShortcut } from "@/layout/shortcut";
import { BusyLabel } from "@/layout/spinner";
import { UnsavedGuard } from "@/layout/unsaved";
import { patch } from "./editing/api.ts";
import { useKeys } from "./editing/keys.ts";
import { ConfigEditor } from "./editing/parts.tsx";

const dangerous = (key: string) =>
	key === "core.https_address" ||
	key === "core.trust_password" ||
	key === "core.metrics_address" ||
	key.startsWith("oidc.") ||
	key.startsWith("authorization.");

/** Settings edited on their own page, kept out of the raw key list. */
const managed = (key: string) =>
	key.startsWith("oidc.") ||
	key.startsWith("authorization.") ||
	key.startsWith("logging.");

function sameConfig(a: Record<string, string>, b: Record<string, string>) {
	const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
	return [...keys].every((key) => (a[key] ?? "") === (b[key] ?? ""));
}

export function ServerConfig({
	config,
	etag,
	onReload,
}: {
	config: Record<string, string>;
	etag: string;
	onReload(): void;
}) {
	const t = useT();
	const keys = useKeys("server").filter(({ name }) => !managed(name));
	const [draft, setDraft] = useState<Record<string, string>>(config);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const [confirming, setConfirming] = useState(false);
	const changed = Object.fromEntries(
		Object.keys(draft)
			.filter((key) => draft[key] !== (config[key] ?? ""))
			.map((key) => [key, draft[key]]),
	);
	for (const key of Object.keys(config)) {
		if (!(key in draft) && config[key] !== "") changed[key] = "";
	}
	const dirty = !sameConfig(draft, config);
	const risky = Object.keys(changed).some(dangerous);
	const save = async (): Promise<boolean> => {
		if (!dirty) return true;
		setBusy(true);
		setError(undefined);
		try {
			await patch("/1.0", { config: changed }, etag);
			return true;
		} catch (cause) {
			setError(message(cause));
			setBusy(false);
			return false;
		}
	};
	const form = useRef<HTMLFormElement>(null);
	useSaveShortcut(form, dirty && !busy);
	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (!dirty || busy) return;
		if (risky) setConfirming(true);
		else void save().then((ok) => ok && onReload());
	};
	return (
		<>
			<form ref={form} className="space-y-4 text-sm" onSubmit={submit}>
				<div className="space-y-1.5 rounded-xl border px-3 py-2.5 text-[13px] sm:px-4">
					<p className="text-muted-foreground">
						{t("These settings are managed on their own page:")}
					</p>
					<div className="flex flex-wrap gap-x-4 gap-y-1">
						<Link to="/access/settings" className="item-link font-medium">
							{t("OpenID Connect")} · {t("Access")} › {t("Settings")}
							<Glyph name="open" />
						</Link>
						<Link
							to="/settings"
							search={{ tab: "history" }}
							className="item-link font-medium"
						>
							{t("Logs")} · {t("Server")} › {t("History and logs")}
							<Glyph name="open" />
						</Link>
					</div>
				</div>
				<ConfigEditor
					label={t("Configuration")}
					value={draft}
					keys={keys}
					hidden={managed}
					variant="cards"
					filterable
					onChange={setDraft}
				/>
				{error && (
					<div
						role="alert"
						className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
					>
						<p className="min-w-0 break-words">{error}</p>
						<button type="button" className="control" onClick={onReload}>
							{t("Reload")}
						</button>
					</div>
				)}
				{dirty && (
					<div className="enter flex justify-end gap-2">
						<button
							type="button"
							className="control"
							onClick={() => {
								setDraft(config);
								setError(undefined);
							}}
						>
							{t("Discard")}
						</button>
						<button
							type="submit"
							disabled={busy}
							aria-busy={busy}
							className="primary disabled:opacity-50"
						>
							<BusyLabel busy={busy}>{t("Save")}</BusyLabel>
							<SaveKey />
						</button>
					</div>
				)}
			</form>
			<UnsavedGuard
				dirty={dirty}
				onSave={async () => {
					const ok = await save();
					if (!ok) throw new Error(t("The configuration was not saved."));
					onReload();
					return true;
				}}
			/>
			{confirming && (
				<ConfirmDialog
					title={t("Change server configuration?")}
					submit={t("Save changes")}
					danger={false}
					onClose={() => setConfirming(false)}
					onConfirm={async () => {
						const ok = await save();
						if (ok) onReload();
						else throw new Error(t("The configuration was not saved."));
					}}
				>
					<p className="text-muted-foreground">
						{t(
							"An address, trust password, OIDC or authorization setting can stop clients from reaching or signing in to this server, including you. Root access on the Unix socket remains available for recovery.",
						)}
					</p>
				</ConfirmDialog>
			)}
		</>
	);
}
