// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { logsExposed } from "@/activity/logs-api";
import { translate, useT } from "@/i18n";
import { message } from "@/instance/api";
import { Announcement } from "@/layout/announcement";
import {
	ConfirmDialog,
	Glyph,
	Info,
	LeavePrompt,
	Select,
	type SelectOption,
} from "@/layout/controls";
import { AdvancedIcon, GuidedIcon, SignInIcon } from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
import { SaveKey, useSaveShortcut } from "@/layout/shortcut";
import { BusyLabel } from "@/layout/spinner";
import { UnsavedGuard } from "@/layout/unsaved";
import { Empty, LoadError, RefreshButton, Status } from "@/monitoring/panels";
import {
	readProjects,
	readServerSettings,
	type ServerState,
	saveServerConfig,
} from "./api";
import { readScriptlet } from "./groups.ts";
import { logsWarning, SignInSetup } from "./setup.tsx";
import { isOpenToAll } from "./sign-in.ts";
import { Field, Input, TextArea } from "./ui";
import { useLoaded } from "./use-loaded";

interface FieldInfo {
	key: string;
	label: string;
	description: string;
	doc: string;
}

interface RouteField extends FieldInfo {
	options: SelectOption[];
}

const oidcFields: FieldInfo[] = [
	{
		key: "oidc.issuer",
		label: "Issuer",
		description: "Discovery URL of the OpenID Connect provider.",
		doc: "server_config/#server-oidc:oidc.issuer",
	},
	{
		key: "oidc.client.id",
		label: "Client ID",
		description:
			"Client ID registered for Incus at the provider. It must not be shared with another application.",
		doc: "server_config/#server-oidc:oidc.client.id",
	},
	{
		key: "oidc.audience",
		label: "Audience",
		description:
			"Expected audience value. When set, opaque access tokens are rejected because their audience cannot be verified.",
		doc: "server_config/#server-oidc:oidc.audience",
	},
	{
		key: "oidc.scopes",
		label: "Scopes",
		description: "Comma-separated list of scopes requested from the provider.",
		doc: "server_config/#server-oidc:oidc.scopes",
	},
	{
		key: "oidc.claim",
		label: "Claim",
		description:
			"Token claim used as the user name. It must be present in the access token, or in the ID token for opaque tokens.",
		doc: "server_config/#server-oidc:oidc.claim",
	},
];

const builtInOptions: SelectOption[] = [
	{ value: "builtin", label: "Built-in" },
	{ value: "allow", label: "Allow" },
	{ value: "deny", label: "Deny" },
	{ value: "openfga", label: "OpenFGA" },
	{ value: "scriptlet", label: "Scriptlet" },
];

const inheritOptions: SelectOption[] = [
	{ value: "inherit", label: "Inherit" },
	{ value: "allow", label: "Allow" },
	{ value: "deny", label: "Deny" },
	{ value: "openfga", label: "OpenFGA" },
	{ value: "scriptlet", label: "Scriptlet" },
];

const restrictedOptions: SelectOption[] = [
	{ value: "inherit", label: "Inherit" },
	{ value: "tls", label: "TLS" },
	{ value: "allow", label: "Allow" },
	{ value: "deny", label: "Deny" },
	{ value: "openfga", label: "OpenFGA" },
	{ value: "scriptlet", label: "Scriptlet" },
];

const routingFields: RouteField[] = [
	{
		key: "authorization.client.tls",
		label: "TLS",
		description:
			"Authorization driver for clients using an unrestricted TLS certificate.",
		doc: "server_config/#server-authorization:authorization.client.tls",
		options: inheritOptions,
	},
	{
		key: "authorization.client.tls-restricted",
		label: "Restricted TLS",
		description:
			"Authorization driver for clients using a restricted, project-scoped certificate. Keep TLS unless the other driver enforces the same project restrictions.",
		doc: "server_config/#server-authorization:authorization.client.tls-restricted",
		options: restrictedOptions,
	},
	{
		key: "authorization.client.oidc",
		label: "OpenID Connect",
		description:
			"Authorization driver for clients signed in with OpenID Connect.",
		doc: "server_config/#server-authorization:authorization.client.oidc",
		options: inheritOptions,
	},
	{
		key: "authorization.client.unix",
		label: "Unix socket",
		description:
			"Authorization driver for local clients connecting over the Unix socket.",
		doc: "server_config/#server-authorization:authorization.client.unix",
		options: inheritOptions,
	},
	{
		key: "authorization.client.default",
		label: "Default",
		description:
			"Authorization driver for every client class not set above. When unset, each class uses its built-in route; classes with no route are denied.",
		doc: "server_config/#server-authorization:authorization.client.default",
		options: builtInOptions,
	},
];

const openfgaFields: FieldInfo[] = [
	{
		key: "authorization.openfga.api.url",
		label: "API URL",
		description: "URL of the OpenFGA server.",
		doc: "server_config/#server-authorization:authorization.openfga.api.url",
	},
	{
		key: "authorization.openfga.store.id",
		label: "Store ID",
		description: "Identifier of the OpenFGA permission store.",
		doc: "server_config/#server-authorization:authorization.openfga.store.id",
	},
	{
		key: "authorization.openfga.api.token",
		label: "API token",
		description: "Token used to authenticate with the OpenFGA server.",
		doc: "server_config/#server-authorization:authorization.openfga.api.token",
	},
];

const identifierField: FieldInfo = {
	key: "authorization.openfga.tls.identifier",
	label: "TLS identifier",
	description:
		"Certificate attribute used as the OpenFGA user for TLS clients. Defaults to the certificate name.",
	doc: "server_config/#server-authorization:authorization.openfga.tls.identifier",
};

const identifierOptions: SelectOption[] = [
	{ value: "default", label: "Default" },
	{ value: "name", label: "Name" },
	{ value: "fingerprint", label: "Fingerprint" },
];

const scriptletField: FieldInfo = {
	key: "authorization.scriptlet",
	label: "Scriptlet",
	description:
		"Starlark scriptlet that decides whether each request is allowed.",
	doc: "server_config/#server-authorization:authorization.scriptlet",
};

const allFields: FieldInfo[] = [
	...oidcFields,
	...routingFields,
	...openfgaFields,
	identifierField,
	scriptletField,
];

const allKeys = allFields.map(({ key }) => key);

function OnOff({ on }: { on: boolean }) {
	return (
		<Status status={on ? "Online" : "Disabled"}>
			{on ? translate("On") : translate("Off")}
		</Status>
	);
}

function InfoButton({ field }: { field: FieldInfo }) {
	return (
		<Info about={field.label} page={field.doc}>
			{translate(field.description)}
		</Info>
	);
}

function SettingsForm({
	server,
	etag,
	onDirty,
	onReload,
}: {
	server: ServerState;
	etag: string;
	onDirty(dirty: boolean): void;
	onReload(): void;
}) {
	const t = useT();
	const saved = server.config ?? {};
	const [draft, setDraft] = useState<Record<string, string>>(() =>
		Object.fromEntries(allKeys.map((key) => [key, saved[key] ?? ""])),
	);
	const [confirming, setConfirming] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const value = (key: string) => draft[key] ?? "";
	const change = (key: string, next: string) =>
		setDraft((current) => ({ ...current, [key]: next }));
	const selectValue = (key: string, options: SelectOption[]) => {
		const raw = value(key);
		return raw === "" ? options[0].value : raw;
	};
	const changeSelect = (key: string, options: SelectOption[], next: string) =>
		change(key, next === options[0].value ? "" : next);
	const dirty = allKeys.some((key) => value(key) !== (saved[key] ?? ""));
	const report = useRef(onDirty);
	useEffect(() => {
		report.current = onDirty;
	});
	useEffect(() => {
		report.current(dirty);
	}, [dirty]);
	const oidcOn = Boolean(saved["oidc.issuer"] && saved["oidc.client.id"]);
	const openfgaOn = Boolean(
		saved["authorization.openfga.api.url"] &&
			saved["authorization.openfga.store.id"] &&
			saved["authorization.openfga.api.token"],
	);
	const scriptletOn = Boolean(saved["authorization.scriptlet"]);
	const form = useRef<HTMLFormElement>(null);
	useSaveShortcut(form, dirty && !busy);
	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (!dirty || busy) return;
		setConfirming(true);
	};
	const save = async () => {
		if (!dirty) return { ok: true as const };
		setBusy(true);
		setError(undefined);
		try {
			const next = { ...saved };
			for (const key of allKeys) {
				const nextValue = draft[key] ?? "";
				if (nextValue === (saved[key] ?? "")) continue;
				if (nextValue === "") delete next[key];
				else next[key] = nextValue;
			}
			await saveServerConfig(next, etag);
			return { ok: true as const };
		} catch (cause) {
			const reason = message(cause);
			setError(reason);
			setBusy(false);
			return { ok: false as const, reason };
		}
	};
	const apply = async () => {
		const result = await save();
		if (!result.ok) return;
		onReload();
	};
	const saveFromGuard = async () => {
		const result = await save();
		if (!result.ok) throw new Error(result.reason);
		onReload();
		return true;
	};
	const discard = () =>
		setDraft(Object.fromEntries(allKeys.map((key) => [key, saved[key] ?? ""])));
	return (
		<>
			<form ref={form} className="form-page space-y-8 pb-4" onSubmit={submit}>
				<section className="space-y-4">
					<div className="flex items-center gap-3">
						<h2 className="text-sm font-medium">{t("OpenID Connect")}</h2>
						<OnOff on={oidcOn} />
					</div>
					<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
						{oidcFields.map((field) => (
							<Field
								key={field.key}
								label={translate(field.label)}
								info={<InfoButton field={field} />}
							>
								<Input
									aria-label={translate(field.label)}
									value={value(field.key)}
									onChange={(event) => change(field.key, event.target.value)}
								/>
							</Field>
						))}
					</div>
				</section>
				<section className="space-y-8">
					<h2 className="text-sm font-medium">{t("Authorization")}</h2>
					<div className="space-y-4">
						<h3 className="text-sm font-medium">{t("Client routing")}</h3>
						<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
							{routingFields.map((field) => (
								<Field
									key={field.key}
									label={translate(field.label)}
									info={<InfoButton field={field} />}
								>
									<Select
										label={translate(field.label)}
										value={selectValue(field.key, field.options)}
										options={field.options}
										onChange={(next) =>
											changeSelect(field.key, field.options, next)
										}
									/>
								</Field>
							))}
						</div>
					</div>
					<div className="space-y-4">
						<div className="flex items-center gap-3">
							<h3 className="text-sm font-medium">{t("OpenFGA")}</h3>
							<OnOff on={openfgaOn} />
						</div>
						<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
							{openfgaFields.map((field) => (
								<Field
									key={field.key}
									label={translate(field.label)}
									info={<InfoButton field={field} />}
								>
									<Input
										aria-label={translate(field.label)}
										type={
											field.key === "authorization.openfga.api.token"
												? "password"
												: "text"
										}
										value={value(field.key)}
										onChange={(event) => change(field.key, event.target.value)}
									/>
								</Field>
							))}
							<Field
								label={translate(identifierField.label)}
								info={<InfoButton field={identifierField} />}
							>
								<Select
									label={identifierField.label}
									value={selectValue(identifierField.key, identifierOptions)}
									options={identifierOptions}
									onChange={(next) =>
										changeSelect(identifierField.key, identifierOptions, next)
									}
								/>
							</Field>
						</div>
					</div>
					<div className="space-y-4">
						<div className="flex items-center gap-3">
							<h3 className="text-sm font-medium">
								{t("Scriptlet authorization")}
							</h3>
							<OnOff on={scriptletOn} />
						</div>
						<Field
							label={translate(scriptletField.label)}
							info={<InfoButton field={scriptletField} />}
						>
							<TextArea
								aria-label={translate(scriptletField.label)}
								rows={5}
								className="min-h-32"
								value={value(scriptletField.key)}
								onChange={(event) =>
									change(scriptletField.key, event.target.value)
								}
							/>
							{readScriptlet(saved[scriptletField.key]).state === "ours" && (
								<p className="mt-1.5 text-[13px] text-muted-foreground">
									{t(
										"Written by the guided setup. A change here makes it hand-written.",
									)}
								</p>
							)}
						</Field>
					</div>
				</section>
				{error && (
					<div
						role="alert"
						className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
					>
						<p className="min-w-0 break-words">{error}</p>
						<button
							type="button"
							className="control"
							onClick={() => {
								setError(undefined);
								onReload();
							}}
						>
							{t("Reload")}
						</button>
					</div>
				)}
				{dirty && (
					<div
						data-keep-clear
						className="enter sticky bottom-0 z-10 flex justify-end gap-2 border-t bg-background py-3"
					>
						<button type="button" className="control" onClick={discard}>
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
				description={t(
					"Your changes have not been saved. A wrong sign-in or authorization setting can stop everyone from signing in, including you.",
				)}
				onSave={saveFromGuard}
			/>
			{confirming && (
				<ConfirmDialog
					title={t("Change sign-in settings?")}
					submit={t("Save changes")}
					onClose={() => setConfirming(false)}
					onConfirm={apply}
				>
					<p>
						{t(
							"A wrong setting can stop everyone from signing in, including you. Root access on the server's Unix socket remains available for recovery.",
						)}
					</p>
					{isOpenToAll(draft) && (
						<p className="text-destructive">
							{t("Everyone the provider lets in will have full access.")}
						</p>
					)}
					{logsExposed(saved) && (
						<p className="text-(--warning)">
							{t("Renew access to the logs first")}. {t(logsWarning)}
						</p>
					)}
				</ConfirmDialog>
			)}
		</>
	);
}

function SettingsSkeleton() {
	return (
		<div className="space-y-6">
			{["openid", "authorization"].map((section) => (
				<div key={section} className="space-y-4">
					<Skeleton className="h-4 w-36" />
					<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
						{["w-24", "w-32", "w-20", "w-28", "w-36"].map((width) => (
							<div key={width} className="space-y-2">
								<Skeleton className={`h-3.5 ${width}`} />
								<Skeleton className="h-9 w-full" />
							</div>
						))}
					</div>
				</div>
			))}
		</div>
	);
}

const readSignIn = async (signal: AbortSignal) => {
	const [settings, projects] = await Promise.all([
		readServerSettings(signal),
		readProjects(signal),
	]);
	return {
		...settings,
		projects: projects.sort((a, b) => a.name.localeCompare(b.name)),
	};
};

export function SignInSettings() {
	const t = useT();
	const { data, error, refresh } = useLoaded(readSignIn);
	const [chosen, setChosen] = useState<"setup" | "advanced">("setup");
	const [dirty, setDirty] = useState(false);
	const [leaving, setLeaving] = useState(false);
	const config = data?.data.config;
	const extensions = data?.data.api_extensions ?? [];
	const guided =
		extensions.includes("authorization_client_routing") &&
		extensions.includes("authorization_scriptlet_claims");
	const view = guided ? chosen : "advanced";
	const swap = () => {
		setLeaving(false);
		setDirty(false);
		setChosen(view === "setup" ? "advanced" : "setup");
	};
	const requestSwap = () => (dirty ? setLeaving(true) : swap());
	const swapButton = config && guided && (
		<button type="button" className="control" onClick={requestSwap}>
			{view === "setup" ? (
				<AdvancedIcon className="size-4" />
			) : (
				<GuidedIcon className="size-4" />
			)}
			{view === "setup" ? t("Advanced settings") : t("Guided setup")}
		</button>
	);
	return (
		<>
			<PageHeader title={t("Settings")}>
				{swapButton && <div className="max-sm:hidden">{swapButton}</div>}
				<RefreshButton onRefresh={refresh} />
			</PageHeader>
			<div className="space-y-4">
				<div>
					<Link
						to="/settings"
						search={{ tab: "configuration" }}
						className="item-link text-[13px] text-muted-foreground"
					>
						{t("Server configuration")}
						<Glyph name="open" />
					</Link>
				</div>
				{error && (
					<LoadError message={error} stale={!!data} onRetry={refresh} />
				)}
				{!data && !error && <SettingsSkeleton />}
				{data && !config && (
					<Empty icon={SignInIcon}>
						{t("Only administrators can change how people sign in.")}
					</Empty>
				)}
				{config && isOpenToAll(config) && (
					<div>
						<Announcement
							title={t("Everyone who signs in has full access")}
							message={t(
								"The provider is connected, but nothing limits what its people can do.",
							)}
							actions={
								view === "advanced" &&
								guided && (
									<button
										type="button"
										className="control"
										onClick={requestSwap}
									>
										{t("Guided setup")}
									</button>
								)
							}
						/>
					</div>
				)}
				{data && config && view === "setup" && (
					<SignInSetup
						key={data.etag}
						server={data.data}
						etag={data.etag}
						projects={data.projects}
						onDirty={setDirty}
						onAdvanced={requestSwap}
						onReload={refresh}
					/>
				)}
				{data && config && view === "advanced" && (
					<SettingsForm
						key={data.etag}
						server={data.data}
						etag={data.etag}
						onDirty={setDirty}
						onReload={refresh}
					/>
				)}
				{swapButton && (
					<div className="border-t pt-4 sm:hidden">{swapButton}</div>
				)}
			</div>
			{leaving && (
				<LeavePrompt
					title="Discard your changes?"
					onKeep={() => setLeaving(false)}
					onDiscard={swap}
				/>
			)}
		</>
	);
}
