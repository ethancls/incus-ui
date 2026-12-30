// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { message } from "@/instance/api";
import { ConfirmDialog, useDrawerGuard } from "@/layout/controls";
import { UploadIcon } from "@/layout/icons";
import { type Certificate, replaceCertificate } from "./api.ts";
import { Field, TextArea } from "./ui";

export function ReplaceCertificate({
	fingerprint,
	etag,
	change,
	onDone,
}: {
	fingerprint: string;
	etag: string;
	change: Pick<
		Certificate,
		"name" | "description" | "projects" | "restricted" | "type"
	>;
	onDone(): void;
}) {
	const t = useT();
	const [pem, setPem] = useState("");
	const [file, setFile] = useState<string>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const [confirming, setConfirming] = useState(false);
	const persist = async () => {
		setBusy(true);
		setError(undefined);
		try {
			await replaceCertificate(
				fingerprint,
				{ ...change, certificate: `${pem.trim()}\n` },
				etag,
			);
			onDone();
		} catch (cause) {
			const reason = message(cause);
			setError(reason);
			setBusy(false);
			throw new Error(reason);
		}
	};
	useDrawerGuard(pem !== "", pem.trim() ? persist : undefined);
	const replace = async () => {
		try {
			await persist();
		} catch {
			// ConfirmDialog keeps its own message.
		}
		setBusy(false);
		setConfirming(false);
	};
	return (
		<div className="space-y-3 border-t pt-4 text-sm">
			<h3 className="font-medium">{t("Replace certificate")}</h3>
			<Field label={t("New certificate")}>
				<TextArea
					aria-label={t("New certificate")}
					rows={4}
					value={pem}
					placeholder="-----BEGIN CERTIFICATE-----"
					className="min-h-28"
					onChange={(event) => {
						setPem(event.target.value);
						setFile(undefined);
					}}
				/>
			</Field>
			<label className="control w-fit max-w-full cursor-pointer">
				<UploadIcon className="size-4 shrink-0 text-muted-foreground" />
				<span className="truncate">{file ?? t("Choose a file")}</span>
				<input
					type="file"
					aria-label={t("Upload replacement certificate")}
					accept=".pem,.crt,.cer,text/plain,application/x-pem-file"
					className="sr-only"
					onChange={(event) => {
						const chosen = event.target.files?.[0];
						if (!chosen) return;
						setFile(chosen.name);
						void chosen.text().then(setPem);
					}}
				/>
			</label>
			<p className="text-muted-foreground">
				{t(
					"Replacing keeps the name, description and project restrictions above. Clients using the old certificate lose access until they trust the new one.",
				)}
			</p>
			{error && (
				<p role="alert" className="break-words text-destructive">
					{error}
				</p>
			)}
			<div className="flex justify-end">
				<button
					type="button"
					className="control"
					disabled={!pem.trim() || busy}
					onClick={() => setConfirming(true)}
				>
					{t("Replace certificate")}
				</button>
			</div>
			{confirming && (
				<ConfirmDialog
					title={t("Replace this certificate?")}
					submit={t("Replace")}
					onClose={() => setConfirming(false)}
					onConfirm={replace}
				>
					<p>
						{t(
							"The stored certificate is replaced. Clients using the old one lose access until they trust the new one.",
						)}
					</p>
				</ConfirmDialog>
			)}
		</div>
	);
}
