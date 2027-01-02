// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Field, Input, SkeletonLines, TextArea } from "@/access/ui";
import { Labelled } from "@/cluster/form";
import { path } from "@/create/api";
import { translate, useT } from "@/i18n";
import { formatDate, json, message, run } from "@/instance/api";
import { Drawer, DrawerCancel } from "@/layout/controls";
import { Secret } from "@/layout/secret";
import { BusyLabel } from "@/layout/spinner";
import { request } from "@/monitoring/api";
import type { Image } from "./api.ts";
import { Failure } from "./editing/ui.tsx";

interface SecretInfo {
	operation: string;
	secret: string;
	expires?: string;
}

async function createSecret(
	fingerprint: string,
	project: string,
): Promise<SecretInfo> {
	const { operation, metadata } = await request<{
		id?: string;
		metadata?: { secret?: string; expiresAt?: string };
	}>(
		path(["images", fingerprint, "secret"], {
			project: project === "default" ? undefined : project,
		}),
		{ method: "POST" },
	);
	const secret = metadata?.metadata?.secret;
	if (!secret) throw new Error(translate("Incus did not return a secret."));
	return {
		operation: operation || `/1.0/operations/${metadata?.id}`,
		secret,
		expires: metadata?.metadata?.expiresAt,
	};
}

export function PushImageDrawer({
	image,
	onClose,
}: {
	image: Image;
	onClose(): void;
}) {
	const t = useT();
	const formElement = useRef<HTMLFormElement>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const [pushed, setPushed] = useState<string>();
	const [dirty, setDirty] = useState(false);
	const check = (form: HTMLFormElement) => {
		const data = new FormData(form);
		setDirty(
			["target", "secret", "project", "certificate"].some(
				(name) => String(data.get(name) ?? "").trim() !== "",
			),
		);
	};
	const push = async () => {
		if (busy) return;
		const form = formElement.current
			? new FormData(formElement.current)
			: undefined;
		if (!form) return;
		const target = String(form.get("target")).trim();
		const secret = String(form.get("secret")).trim();
		const certificate = String(form.get("certificate")).trim();
		const project = String(form.get("project")).trim();
		if (!target) throw new Error(t("Target server is required."));
		if (!secret) throw new Error(t("Secret is required."));
		setBusy(true);
		setError(undefined);
		try {
			await run(
				path(["images", image.fingerprint, "export"], {
					project: image.project === "default" ? undefined : image.project,
				}),
				json("POST", {
					target,
					secret,
					...(certificate && { certificate: `${certificate}\n` }),
					...(project && { project }),
				}),
			);
			setPushed(target);
			setDirty(false);
		} catch (cause) {
			const reason = message(cause);
			setError(reason);
			setBusy(false);
			throw new Error(reason);
		}
		setBusy(false);
	};
	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		try {
			await push();
		} catch {
			// The message stays beside the form and in the leave prompt.
		}
	};
	return (
		<Drawer
			title={t("Push image")}
			open
			onClose={onClose}
			dirty={!pushed && dirty}
			onSave={!pushed && dirty ? push : undefined}
		>
			{pushed ? (
				<div className="space-y-4 text-sm">
					<p>
						{t("Pushed to")} {pushed}.
					</p>
					<div className="flex justify-end">
						<DrawerCancel>{t("Done")}</DrawerCancel>
					</div>
				</div>
			) : (
				<form
					ref={formElement}
					onInput={(event) => check(event.currentTarget)}
					onChange={(event) => check(event.currentTarget)}
					className="flex min-h-full flex-col gap-4 text-sm"
					onSubmit={submit}
				>
					<div className="space-y-3">
						<Field label={t("Target server")}>
							<Input
								aria-label={t("Target server")}
								name="target"
								required
								placeholder="https://192.168.1.230:8443"
							/>
						</Field>
						<Field label={t("Secret")}>
							<Input aria-label={t("Secret")} name="secret" required />
						</Field>
						<Field label={t("Project")}>
							<Input
								aria-label={t("Project")}
								name="project"
								placeholder="default"
							/>
						</Field>
						<Field label={t("Server certificate")}>
							<TextArea
								aria-label={t("Server certificate")}
								name="certificate"
								rows={4}
								className="min-h-28"
								placeholder="-----BEGIN CERTIFICATE-----"
							/>
						</Field>
					</div>
					<p className="text-muted-foreground">
						{t(
							"Create an image receive token on the target server and paste its secret here. The certificate is only needed when the target is self-signed.",
						)}
					</p>
					{error && (
						<p role="alert" className="break-words text-destructive">
							{error}
						</p>
					)}
					<div className="sticky bottom-0 mt-auto flex justify-end gap-2 bg-popover pt-2">
						<DrawerCancel />
						<button
							type="submit"
							disabled={busy}
							aria-busy={busy}
							className="primary disabled:opacity-50"
						>
							<BusyLabel busy={busy}>{t("Push")}</BusyLabel>
						</button>
					</div>
				</form>
			)}
		</Drawer>
	);
}

export function ImageSecretDrawer({
	image,
	onClose,
}: {
	image: Image;
	onClose(): void;
}) {
	const t = useT();
	const [secret, setSecret] = useState<SecretInfo>();
	const [error, setError] = useState<string>();
	const [busy, setBusy] = useState(true);
	const [revoked, setRevoked] = useState(false);
	const pending = useRef<Promise<SecretInfo> | null>(null);
	useEffect(() => {
		let live = true;
		pending.current ??= createSecret(image.fingerprint, image.project);
		pending.current.then(
			(info) => {
				if (!live) return;
				setSecret(info);
				setBusy(false);
			},
			(cause) => {
				if (!live) return;
				setError(message(cause));
				setBusy(false);
			},
		);
		return () => {
			live = false;
		};
	}, [image.fingerprint, image.project]);
	const revoke = async () => {
		if (!secret) return;
		setBusy(true);
		setError(undefined);
		try {
			await request(secret.operation, { method: "DELETE" });
			setRevoked(true);
		} catch (cause) {
			setError(message(cause));
			setBusy(false);
		}
	};
	const download = secret
		? `${location.origin}/1.0/images/${encodeURIComponent(image.fingerprint)}/export?public&secret=${encodeURIComponent(secret.secret)}${image.project === "default" ? "" : `&project=${encodeURIComponent(image.project)}`}`
		: "";
	return (
		<Drawer title={t("Share image")} open onClose={onClose}>
			{revoked ? (
				<div className="space-y-4 text-sm">
					<p>{t("The secret was revoked.")}</p>
					<div className="flex justify-end">
						<button type="button" className="control" onClick={onClose}>
							{t("Done")}
						</button>
					</div>
				</div>
			) : busy && !secret ? (
				<SkeletonLines />
			) : error && !secret ? (
				<Failure>{error}</Failure>
			) : (
				secret && (
					<div className="space-y-4 text-sm">
						<Labelled label={t("Secret")}>
							<div className="max-h-40 overflow-y-auto font-mono text-[13px]">
								<Secret name={t("the secret")} value={secret.secret} />
							</div>
						</Labelled>
						<Labelled label={t("Download URL")}>
							<div className="max-h-40 overflow-y-auto font-mono text-[13px]">
								<Secret name={t("the address")} value={download} />
							</div>
						</Labelled>
						<p className="text-muted-foreground">
							{t(
								"An unauthenticated client can download the image once with this secret",
							)}
							{secret.expires &&
								t(", until {expires}", {
									expires: formatDate(secret.expires),
								})}
							.
						</p>
						{error && (
							<p role="alert" className="break-words text-destructive">
								{error}
							</p>
						)}
						<div className="flex justify-end gap-2">
							<button
								type="button"
								className="control text-destructive!"
								disabled={busy}
								onClick={() => void revoke()}
							>
								{t("Revoke")}
							</button>
							<button type="button" className="control" onClick={onClose}>
								{t("Close")}
							</button>
						</div>
					</div>
				)
			)}
		</Drawer>
	);
}
