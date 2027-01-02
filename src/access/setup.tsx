// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { logsExposed } from "@/activity/logs-api";
import { translate, useT } from "@/i18n";
import type { MessageKey } from "@/i18n/en";
import { message } from "@/instance/api";
import {
	AddButton,
	Checkbox,
	ConfirmDialog,
	Copy,
	Info,
	RemoveButton,
	Segmented,
	Select,
} from "@/layout/controls";
import { AdvancedIcon, WarningIcon } from "@/layout/icons";
import { SaveKey, useSaveShortcut } from "@/layout/shortcut";
import { BusyLabel } from "@/layout/spinner";
import { UnsavedGuard } from "@/layout/unsaved";
import { Status } from "@/monitoring/panels";
import { changeServerConfig, type Project, type ServerState } from "./api";
import {
	adminGroups,
	type GroupAccess,
	type GroupRule,
	keepsAdmins,
	operatorGroup,
	type Role,
	readScriptlet,
	ruleProblem,
	takenByUsers,
} from "./groups.ts";
import { RoleTable } from "./role-table.tsx";
import { roleNames, roles } from "./roles.ts";
import {
	activeGroups,
	cleanIssuer,
	type Discovery,
	disableChange,
	discover,
	enableChange,
	isGroupAccess,
	isIssuer,
	isProvider,
	type Provider,
	sharesScriptlet,
	splitScopes,
	usesOidc,
} from "./sign-in.ts";
import { Field, Input } from "./ui";

/** Said before the configuration goes to readers while it still opens the logs. */
export const logsWarning =
	"Anyone who reads the server configuration could also read the logs.";

const roleOptions = roles.map((value) => ({ value, label: roleNames[value] }));

const needsProject = (role: Role) => role === "operator" || role === "user";

/** Cannot be the name of a project. */
const everyProject = "*";

interface Row extends GroupRule {
	id: number;
}

let nextRow = 0;
const row = (rule: GroupRule): Row => ({ ...rule, id: nextRow++ });

/** One line for each role, to fill or to leave empty. */
const emptyRows = (projects: Project[]) =>
	roles.map((role) =>
		row({
			group: "",
			role,
			project:
				needsProject(role) && projects.length === 1
					? projects[0].name
					: undefined,
		}),
	);

interface Draft extends Provider {
	claim: string;
	standard: boolean;
	rows: Row[];
}

function firstDraft(config: Record<string, string>): Draft {
	const scriptlet = readScriptlet(config["authorization.scriptlet"]);
	const access = scriptlet.state === "none" ? undefined : scriptlet.access;
	return {
		issuer: config["oidc.issuer"] ?? "",
		clientId: config["oidc.client.id"] ?? "",
		scopes:
			config["oidc.scopes"] || "openid, email, profile, groups, offline_access",
		claim: access?.claim ?? "groups",
		standard: access?.standard ?? true,
		rows: (access?.rules ?? []).map(row),
	};
}

const accessFrom = ({ claim, standard, rows }: Draft): GroupAccess => ({
	claim: claim.trim(),
	standard,
	rules: rows
		.filter(({ group }) => group.trim())
		.map(({ group, role, project }) => ({
			group: group.trim(),
			role,
			project,
		})),
});

const fingerprint = (draft: Draft) =>
	JSON.stringify([
		cleanIssuer(draft.issuer),
		draft.clientId.trim(),
		splitScopes(draft.scopes),
		accessFrom(draft),
	]);

function Note({ children }: { children: ReactNode }) {
	return (
		<p className="mt-1.5 text-[13px] break-words text-muted-foreground">
			{children}
		</p>
	);
}

const callback = () => `https://${location.host}/oidc/callback`;

function CallbackAddress() {
	return <Copy mono value={callback()} />;
}

function CallbackInfo() {
	const t = useT();
	return (
		<Info
			about="Callback address"
			page="authentication/#openid-connect-authentication"
		>
			<p>
				{t(
					"The provider sends people back here after they sign in. Register one for each address you open this page with.",
				)}
			</p>
			<p>
				{t(
					"Incus builds it from the host name it receives, so a reverse proxy must pass the Host header unchanged.",
				)}
			</p>
		</Info>
	);
}

function TokenInfo() {
	const t = useT();
	return (
		<Info
			about="Groups in the access token"
			page="authentication/#openid-connect-authentication"
		>
			<p>
				{t(
					"Incus reads the access token. Many providers put groups only in the ID token, and then nobody gets in.",
				)}
			</p>
			<p>
				{t(
					"Add the email too, or people show up under an identifier instead of their address.",
				)}
			</p>
			<strong>Pocket ID</strong>
			<p>
				{t(
					"Turn on Claim mappings, create a policy that includes email, email_verified and groups in the access token, and assign it to the Incus client.",
				)}
			</p>
		</Info>
	);
}

function useDiscovery(issuer: string) {
	const [found, setFound] = useState<Discovery & { asked: string }>();
	useEffect(() => {
		if (!isIssuer(issuer)) return;
		const abort = new AbortController();
		const timer = setTimeout(async () => {
			const answer = await discover(issuer, abort.signal);
			if (!abort.signal.aborted)
				setFound(answer && { ...answer, asked: issuer });
		}, 500);
		return () => {
			clearTimeout(timer);
			abort.abort();
		};
	}, [issuer]);
	return found?.asked === issuer ? found : undefined;
}

const claimsNeeded = (claim: string) =>
	[claim.trim(), "email", "email_verified"].filter(Boolean).join(", ");

function ProviderFields({
	draft,
	change,
}: {
	draft: Draft;
	change(next: Partial<Draft>): void;
}) {
	const t = useT();
	const found = useDiscovery(draft.issuer);
	const scopes = splitScopes(draft.scopes);
	const unknown = found?.scopes
		? scopes.filter((scope) => !found.scopes?.includes(scope))
		: [];
	return (
		<div className="space-y-5">
			<div>
				<p className="text-sm">
					{t(
						"Register Incus at your provider as a public client, with this callback address:",
					)}{" "}
					<span className="inline-flex align-middle">
						<CallbackInfo />
					</span>
				</p>
				<div className="mt-2">
					<CallbackAddress />
				</div>
			</div>
			<Field
				label={t("Issuer")}
				info={
					<Info about="Issuer" page="server_config/#server-oidc:oidc.issuer">
						{t(
							"The address of the provider, exactly as it names itself. Its discovery address works too.",
						)}
					</Info>
				}
			>
				<Input
					aria-label={t("Issuer")}
					type="url"
					inputMode="url"
					value={draft.issuer}
					onChange={(event) => change({ issuer: event.target.value })}
					onBlur={() => change({ issuer: cleanIssuer(draft.issuer) })}
				/>
				{draft.issuer.trim() && !isIssuer(draft.issuer) && (
					<Note>{t("Enter a full address that starts with https://.")}</Note>
				)}
				{found && found.issuer !== cleanIssuer(draft.issuer) && (
					<div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px]">
						<Status status="Error">
							{t("The provider calls itself {issuer}.", {
								issuer: found.issuer,
							})}
						</Status>
						<button
							type="button"
							className="control tinted"
							onClick={() => change({ issuer: found.issuer })}
						>
							{t("Use this")}
						</button>
					</div>
				)}
			</Field>
			<Field
				label={t("Client ID")}
				info={
					<Info
						about="Client ID"
						page="server_config/#server-oidc:oidc.client.id"
					>
						{t(
							"The provider gives it when you register Incus. Do not share it with another application. Incus uses no client secret.",
						)}
					</Info>
				}
			>
				<Input
					aria-label={t("Client ID")}
					value={draft.clientId}
					onChange={(event) => change({ clientId: event.target.value })}
				/>
			</Field>
			<Field
				label={t("Scopes")}
				info={
					<Info about="Scopes" page="server_config/#server-oidc:oidc.scopes">
						{t(
							"What Incus asks the provider for. Most providers send groups with the groups scope; remove it if yours refuses it.",
						)}
					</Info>
				}
			>
				<Input
					aria-label={t("Scopes")}
					value={draft.scopes}
					onChange={(event) => change({ scopes: event.target.value })}
				/>
				{!scopes.includes("openid") ? (
					<Note>{t("The openid scope is required.")}</Note>
				) : (
					unknown.length > 0 && (
						<Note>
							{t("The provider does not list: {scopes}.", {
								scopes: unknown.join(", "),
							})}
						</Note>
					)
				)}
			</Field>
			<p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
				{t("Must hold {claims}", { claims: claimsNeeded(draft.claim) })}
				<TokenInfo />
			</p>
		</div>
	);
}

/** What saving changes, one line for each thing. */
function listChanges({
	before,
	after,
	on,
	active,
	replaces,
}: {
	before: Draft;
	after: Draft;
	on: boolean;
	active: boolean;
	replaces: boolean;
}): string[] {
	const lines: string[] = [];
	const say = (label: MessageKey, value: string) =>
		lines.push(
			translate("{label}: {value}", { label: translate(label), value }),
		);
	if (!on) lines.push(translate("Single sign-on turns on"));
	else if (!active) lines.push(translate("These groups start to apply"));
	if (replaces) lines.push(translate("The hand-written scriptlet is replaced"));
	const was = accessFrom(before);
	const will = accessFrom(after);
	if (cleanIssuer(before.issuer) !== cleanIssuer(after.issuer))
		say("Issuer", cleanIssuer(after.issuer));
	if (before.clientId.trim() !== after.clientId.trim())
		say("Client ID", after.clientId.trim());
	const scopes = splitScopes(after.scopes).join(", ");
	if (splitScopes(before.scopes).join(", ") !== scopes) say("Scopes", scopes);
	if (was.claim !== will.claim) say("Groups claim", will.claim);
	if (!active || was.standard !== will.standard)
		say("Standard names", translate(will.standard ? "On" : "Off"));
	const held = (rules: GroupRule[]) =>
		new Set(
			rules.map(({ group, role, project }) =>
				[
					group,
					translate(roleNames[role]),
					role === "admin" ? undefined : (project ?? translate("All projects")),
				]
					.filter(Boolean)
					.join(" · "),
			),
		);
	const old = held(active ? was.rules : []);
	const next = held(will.rules);
	for (const rule of next) if (!old.has(rule)) say("Added", rule);
	for (const rule of old) if (!next.has(rule)) say("Removed", rule);
	return lines;
}

function OwnGroups({
	draft,
	projects,
	change,
}: {
	draft: Draft;
	projects: Project[];
	change(next: Partial<Draft>): void;
}) {
	const t = useT();
	const update = (id: number, next: Partial<GroupRule>) =>
		change({
			rows: draft.rows.map((item) =>
				item.id === id ? { ...item, ...next } : item,
			),
		});
	return (
		<div className="space-y-2">
			{draft.rows.map((item) => {
				const known =
					!item.project || projects.some(({ name }) => name === item.project);
				const options = [
					...(needsProject(item.role)
						? []
						: [{ value: everyProject, label: t("All projects") }]),
					...projects.map(({ name }) => ({ value: name, label: name })),
					...(known || !item.project
						? []
						: [
								{
									value: item.project,
									label: item.project,
									detail: "Not found",
								},
							]),
				];
				const problem = item.group.trim()
					? ruleProblem({ ...item, group: item.group.trim() }, draft.standard)
					: undefined;
				return (
					<div key={item.id}>
						<div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
							<Input
								aria-label={t("Group")}
								placeholder={t("Group")}
								className="max-sm:col-span-3"
								value={item.group}
								onChange={(event) =>
									update(item.id, { group: event.target.value })
								}
							/>
							<Select
								label="Role"
								value={item.role}
								options={roleOptions}
								onChange={(role) =>
									update(item.id, {
										role: role as Role,
										project: role === "admin" ? undefined : item.project,
									})
								}
							/>
							<Select
								label="Project"
								placeholder="Project"
								disabled={item.role === "admin"}
								value={
									item.project ?? (needsProject(item.role) ? "" : everyProject)
								}
								options={options}
								onChange={(project) =>
									update(item.id, {
										project: project === everyProject ? undefined : project,
									})
								}
							/>
							<RemoveButton
								label="Remove group"
								onClick={() =>
									change({
										rows: draft.rows.filter(({ id }) => id !== item.id),
									})
								}
							/>
						</div>
						{problem && (
							<Note>
								{problem === "standard"
									? t("Standard names start with incus-. Use another name.")
									: problem === "project"
										? t("Choose a project.")
										: t("This name cannot be used.")}
							</Note>
						)}
						{!problem && !known && (
							<Note>
								{t("There is no project named {project}.", {
									project: item.project,
								})}
							</Note>
						)}
					</div>
				);
			})}
			<AddButton
				onClick={() =>
					change({
						rows: [
							...draft.rows,
							row({
								group: "",
								role:
									draft.standard || draft.rows.length ? "operator" : "admin",
							}),
						],
					})
				}
			>
				{t(draft.standard ? "Add another group" : "Add a group")}
			</AddButton>
		</div>
	);
}

/** Projects whose operators could reach the host, since nothing restricts their devices. */
function OpenProjects({
	access,
	projects,
}: {
	access: GroupAccess;
	projects: Project[];
}) {
	const t = useT();
	const open = projects
		.filter(
			({ name, config }) =>
				config?.restricted !== "true" &&
				((access.standard && operatorGroup(name)) ||
					access.rules.some(
						({ role, project }) => role === "operator" && project === name,
					)),
		)
		.map(({ name }) => name);
	if (!open.length) return null;
	const names = open.slice(0, 3).join(", ");
	return (
		<p className="flex items-start gap-1.5 text-[13px] text-(--warning)">
			<span>
				{open.length > 3
					? t(
							"Operators of {names} and {count} more could take control of the host.",
							{ names, count: open.length - 3 },
						)
					: t("Operators of {names} could take control of the host.", {
							names,
						})}
			</span>
			<Info
				about="Unrestricted projects"
				page="reference/projects/#project-restrictions"
			>
				<p>
					{t(
						"A project without restrictions lets its operators attach host disks or create privileged containers.",
					)}
				</p>
				<p>
					{t(
						"Set restricted to true on the project, or give the operator role only to people you trust with the server.",
					)}
				</p>
			</Info>
		</p>
	);
}

/** A line about what stops or changes the save, next to what it concerns. */
function Concern({
	title,
	children,
	actions,
	danger = false,
}: {
	title: string;
	children?: ReactNode;
	actions?: ReactNode;
	danger?: boolean;
}) {
	return (
		<div
			role={danger ? "alert" : undefined}
			className="flex items-start gap-2 text-[13px]"
		>
			<WarningIcon
				aria-hidden="true"
				className={`size-4 shrink-0 ${danger ? "text-destructive" : "text-(--warning)"}`}
			/>
			<div className="min-w-0 space-y-2">
				<p className="font-medium break-words">{title}</p>
				{children && (
					<p className="break-words text-muted-foreground">{children}</p>
				)}
				{actions && (
					<div className="flex flex-wrap items-center gap-3">{actions}</div>
				)}
			</div>
		</div>
	);
}

function GroupFields({
	draft,
	projects,
	change,
}: {
	draft: Draft;
	projects: Project[];
	change(next: Partial<Draft>): void;
}) {
	const t = useT();
	return (
		<>
			<RoleTable
				access={accessFrom(draft)}
				projects={projects.map(({ name }) => name)}
			/>
			<div>
				<span className="flex min-h-5 items-center gap-1.5 text-[13px] text-muted-foreground">
					{t("Group names")}
				</span>
				<Segmented
					label={t("Group names")}
					className="mt-1! sm:max-w-80"
					value={draft.standard ? "standard" : "own"}
					choices={[
						{ value: "standard", label: t("Standard names") },
						{ value: "own", label: t("My own names") },
					]}
					onChange={(next) =>
						change({
							standard: next === "standard",
							rows:
								next === "own" && !draft.rows.length
									? emptyRows(projects)
									: draft.rows,
						})
					}
				/>
			</div>
			{draft.standard && (
				<p className="text-sm">
					{t("Create the groups you need at your provider.")}{" "}
					<span className="text-muted-foreground">
						{t(
							"New projects follow the same names. Renaming a project changes the names it expects.",
						)}
					</span>
				</p>
			)}
			<OwnGroups draft={draft} projects={projects} change={change} />
			<p className="text-[13px] text-muted-foreground">
				{t("Anyone in none of these groups gets no access.")}
			</p>
			<OpenProjects access={accessFrom(draft)} projects={projects} />
			<div className="sm:max-w-80">
				<Field label={t("Groups claim")} info={<TokenInfo />}>
					<Input
						aria-label={t("Groups claim")}
						value={draft.claim}
						onChange={(event) => change({ claim: event.target.value })}
					/>
					<Note>{t("It must be in the access token.")}</Note>
				</Field>
			</div>
		</>
	);
}

function Line({ label, children }: { label: ReactNode; children: ReactNode }) {
	return (
		<div className="grid gap-x-4 gap-y-0.5 rounded-lg px-3 py-2 sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-center">
			<dt className="flex items-center gap-1.5 text-muted-foreground">
				{label}
			</dt>
			<dd className="min-w-0 break-words">{children}</dd>
		</div>
	);
}

export function SignInSetup({
	server,
	etag,
	projects,
	onDirty,
	onAdvanced,
	onReload,
}: {
	server: ServerState;
	etag: string;
	projects: Project[];
	onDirty(dirty: boolean): void;
	onAdvanced(): void;
	onReload(): void;
}) {
	const t = useT();
	const config = server.config ?? {};
	const [saved] = useState(() => firstDraft(config));
	const [draft, setDraft] = useState(saved);
	const on = usesOidc(config);
	const active = activeGroups(config) !== undefined;
	const [editing, setEditing] = useState(false);
	const [confirming, setConfirming] = useState(false);
	const [replace, setReplace] = useState(false);
	const [staying, setStaying] = useState(false);
	const [leaving, setLeaving] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const provider = useRef<HTMLElement>(null);
	const groups = useRef<HTMLElement>(null);
	const change = (next: Partial<Draft>) =>
		setDraft((current) => ({ ...current, ...next }));

	const access = accessFrom(draft);
	const dirty = fingerprint(draft) !== fingerprint(saved);
	const report = useRef(onDirty);
	useEffect(() => {
		report.current = onDirty;
	});
	useEffect(() => {
		report.current(dirty);
	}, [dirty]);

	const scriptlet = readScriptlet(config["authorization.scriptlet"]);
	const custom = scriptlet.state === "custom";
	const old = active && scriptlet.state === "ours" && scriptlet.version === 1;
	const renamed = old && access.standard ? takenByUsers(projects) : [];
	// Incus never says which groups a person is in, so only they can tell whether they stay.
	const throughProvider = server.auth_user_method === "oidc";
	const lockedOut = throughProvider && !adminGroups(access).length;
	const mayLeave =
		throughProvider &&
		!lockedOut &&
		!(active && keepsAdmins(activeGroups(config), access));
	const shared = !active && sharesScriptlet(config);
	const missing = !isProvider(draft)
		? "provider"
		: !isGroupAccess(access)
			? "groups"
			: undefined;
	const changes = dirty || !active || old;
	// Those who view everything also read the configuration, this address included.
	const leaks =
		logsExposed(config) &&
		(access.standard ||
			access.rules.some(({ role, project }) => role === "viewer" && !project));
	const ready =
		!missing &&
		!shared &&
		(!custom || replace) &&
		!lockedOut &&
		(!mayLeave || staying) &&
		changes;

	const save = async () => {
		if (!ready) throw new Error(t("Finish the setup before saving."));
		setBusy(true);
		setError(undefined);
		try {
			await changeServerConfig(enableChange(draft, access), etag);
		} catch (cause) {
			setBusy(false);
			throw cause;
		}
	};
	const enable = async () => {
		setError(undefined);
		try {
			await save();
			onReload();
		} catch (cause) {
			setError(message(cause));
		}
	};
	useSaveShortcut(() => setConfirming(true), on && ready && !busy);
	const summary = on && isProvider(saved) && !editing;
	const blocked =
		missing === "provider"
			? { text: t("The provider is not complete."), section: provider }
			: missing
				? { text: t("The groups are not complete."), section: groups }
				: shared || (custom && !replace)
					? { text: t("A hand-written scriptlet is in place"), section: groups }
					: lockedOut
						? { text: t("You would lose access"), section: groups }
						: mayLeave && !staying
							? {
									text: t("Check that you stay an administrator"),
									section: groups,
								}
							: undefined;

	return (
		<div className="max-w-4xl space-y-8 px-3 pb-4">
			<section
				ref={provider}
				aria-labelledby="sign-in-provider"
				className="scroll-mt-20 space-y-4"
			>
				<div className="flex flex-wrap items-center gap-3">
					<h2 id="sign-in-provider" className="text-sm font-medium">
						{t("Provider")}
					</h2>
					<span className="mr-auto text-sm">
						<Status status={on ? "Online" : "Disabled"}>
							{on ? t("On") : t("Off")}
						</Status>
					</span>
					{summary && (
						<button
							type="button"
							className="control"
							onClick={() => setEditing(true)}
						>
							{t("Edit")}
						</button>
					)}
					{on && !dirty && (
						<button
							type="button"
							className="control text-destructive!"
							onClick={() => setLeaving(true)}
						>
							{t("Turn off")}
						</button>
					)}
				</div>
				{summary ? (
					<dl className="-mx-3 text-sm">
						<Line label={t("Issuer")}>{cleanIssuer(draft.issuer)}</Line>
						<Line label={t("Client ID")}>{draft.clientId.trim()}</Line>
						<Line
							label={
								<>
									{t("Callback address")}
									<CallbackInfo />
								</>
							}
						>
							<CallbackAddress />
						</Line>
						<Line
							label={
								<>
									{t("Access token")}
									<TokenInfo />
								</>
							}
						>
							{t("Must hold {claims}", {
								claims: claimsNeeded(access.claim),
							})}
						</Line>
					</dl>
				) : (
					<ProviderFields draft={draft} change={change} />
				)}
			</section>
			<section
				ref={groups}
				aria-labelledby="sign-in-groups"
				className="scroll-mt-20 space-y-5"
			>
				<div className="flex flex-wrap items-baseline gap-x-3">
					<h2 id="sign-in-groups" className="text-sm font-medium">
						{t("Groups and roles")}
					</h2>
					{missing === "provider" && (
						<span className="text-[13px] text-muted-foreground">
							{t("Saved once the provider above is complete.")}
						</span>
					)}
				</div>
				{shared ? (
					<Concern
						title={t("Certificates use the scriptlet too")}
						actions={
							<button type="button" className="control" onClick={onAdvanced}>
								<AdvancedIcon className="size-4" />
								{t("Advanced settings")}
							</button>
						}
					>
						{t(
							"Replacing it would lock them out. Give certificates and the Unix socket another route first.",
						)}
					</Concern>
				) : (
					custom && (
						<Concern
							title={t("A hand-written scriptlet is in place")}
							actions={
								<>
									<button
										type="button"
										className="control"
										onClick={onAdvanced}
									>
										{t("View")}
									</button>
									<Checkbox
										label="Replace it"
										checked={replace}
										onChange={setReplace}
									/>
								</>
							}
						>
							{t("These settings replace it.")}
						</Concern>
					)
				)}
				{leaks && (
					<Concern
						title={t("Renew access to the logs first")}
						actions={
							<Link
								to="/settings"
								search={{ tab: "history" }}
								className="control tinted"
							>
								{t("History and logs")}
							</Link>
						}
					>
						{t(logsWarning)}
					</Concern>
				)}
				{lockedOut && (
					<Concern danger title={t("You would lose access")}>
						{t(
							"You are signed in through the provider. Keep one of your groups as administrator.",
						)}
					</Concern>
				)}
				{mayLeave && changes && (
					<Concern
						title={t("Check that you stay an administrator")}
						actions={
							<Checkbox
								label="I am in one of them"
								checked={staying}
								onChange={setStaying}
							/>
						}
					>
						{t(
							"You are signed in through the provider, and Incus does not say which groups you are in. Administrators: {groups}.",
							{ groups: adminGroups(access).join(", ") },
						)}
					</Concern>
				)}
				<GroupFields draft={draft} projects={projects} change={change} />
			</section>
			{error && (
				<Concern
					danger
					title={t("Incus refused the settings")}
					actions={
						<button type="button" className="control" onClick={onReload}>
							{t("Reload")}
						</button>
					}
				>
					{error}
				</Concern>
			)}
			{changes && (
				<div
					data-keep-clear
					className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t bg-background py-3 shadow-[0_2rem_0_var(--background)]"
				>
					{blocked && (
						<button
							type="button"
							className="item-link mr-auto min-w-0 text-left text-[13px] text-muted-foreground"
							onClick={() =>
								blocked.section.current?.scrollIntoView({ block: "start" })
							}
						>
							{blocked.text}
						</button>
					)}
					{dirty && (
						<button
							type="button"
							className="control"
							onClick={() => {
								setDraft(saved);
								setEditing(false);
								setError(undefined);
							}}
						>
							{t("Discard")}
						</button>
					)}
					<button
						type="button"
						className="primary disabled:opacity-50"
						disabled={!ready || busy}
						aria-busy={busy}
						onClick={() => setConfirming(true)}
					>
						<BusyLabel busy={busy}>{on ? t("Save") : t("Enable")}</BusyLabel>
						{on && <SaveKey />}
					</button>
				</div>
			)}
			{confirming && (
				<ConfirmDialog
					title={t("Save these changes?")}
					submit={on ? "Save" : "Enable"}
					danger={false}
					onClose={() => setConfirming(false)}
					onConfirm={enable}
				>
					<ul className="list-disc space-y-1 pl-4 break-words">
						{listChanges({
							before: saved,
							after: draft,
							on,
							active,
							replaces: custom,
						}).map((line) => (
							<li key={line}>{line}</li>
						))}
						{old && (
							<li>
								{t(
									"Viewers also see what may hold secrets, such as cloud-init and environment variables.",
								)}
							</li>
						)}
						{renamed.length > 0 && (
							<li>
								{t(
									"The standard group of {names} changes meaning: give it a group of your own.",
									{ names: renamed.join(", ") },
								)}
							</li>
						)}
					</ul>
				</ConfirmDialog>
			)}
			<UnsavedGuard
				dirty={dirty && !busy}
				description={leaks ? t(logsWarning) : undefined}
				onSave={ready ? save : undefined}
			/>
			{leaving && (
				<ConfirmDialog
					title={t("Turn off single sign-on?")}
					submit={t("Turn off")}
					onClose={() => setLeaving(false)}
					onConfirm={async () => {
						await changeServerConfig(disableChange, etag);
						onReload();
					}}
				>
					<p>
						{server.auth_user_method === "oidc"
							? t(
									"People from the provider lose access at once, including you. Certificates keep working.",
								)
							: t(
									"People from the provider lose access at once. Certificates keep working.",
								)}
					</p>
				</ConfirmDialog>
			)}
		</div>
	);
}
