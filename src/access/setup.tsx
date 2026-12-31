// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useEffect, useRef, useState } from "react";
import { translate, useT } from "@/i18n";
import { message } from "@/instance/api";
import { Announcement } from "@/layout/announcement";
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
import { AdvancedIcon } from "@/layout/icons";
import { SaveKey, useSaveShortcut } from "@/layout/shortcut";
import { BusyLabel } from "@/layout/spinner";
import { UnsavedGuard } from "@/layout/unsaved";
import { Status } from "@/monitoring/panels";
import { changeServerConfig, type Project, type ServerState } from "./api";
import {
	accessOf,
	adminGroup,
	type GroupAccess,
	type GroupRule,
	memberGroup,
	projectViewerGroup,
	type Role,
	readScriptlet,
	ruleProblem,
	viewerGroup,
} from "./groups.ts";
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

type Step = "provider" | "groups" | "review";

const steps: { key: Step; label: string }[] = [
	{ key: "provider", label: "Provider" },
	{ key: "groups", label: "Groups" },
	{ key: "review", label: "Review" },
];

const roles: { value: Role; label: string }[] = [
	{ value: "admin", label: "Administrator" },
	{ value: "member", label: "Member" },
	{ value: "viewer", label: "Viewer" },
];

const roleLabel = (role: Role) =>
	translate(roles.find(({ value }) => value === role)?.label ?? role);

/** Cannot be the name of a project. */
const everyProject = "*";

interface Row extends GroupRule {
	id: number;
}

let nextRow = 0;
const row = (rule: GroupRule): Row => ({ ...rule, id: nextRow++ });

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

function ProviderStep({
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
		</div>
	);
}

function StandardGroups({ projects }: { projects: Project[] }) {
	const t = useT();
	const cell = (label: string, group: string | undefined) => (
		<div className="flex min-w-0 items-baseline gap-2 sm:block">
			<span className="w-24 shrink-0 text-[13px] text-muted-foreground sm:hidden">
				{t(label)}
			</span>
			{group ? (
				<Copy mono value={group} />
			) : (
				<span className="flex items-center gap-1.5 text-muted-foreground">
					{t("Add by hand")}
					<Info about="Add by hand" page="authorization/">
						{t(
							"The standard name of this project could be taken for another group. Give it a group of your own below.",
						)}
					</Info>
				</span>
			)}
		</div>
	);
	const line =
		"grid gap-x-4 gap-y-1 rounded-lg px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.3fr)] sm:items-center";
	return (
		<div className="-mx-3 text-sm">
			<div
				aria-hidden="true"
				className={`${line} text-[13px] text-muted-foreground max-sm:hidden`}
			>
				<span>{t("Project")}</span>
				<span>{t("Can change")}</span>
				<span>{t("Can read")}</span>
			</div>
			<div className="striped">
				<div className={line}>
					<span>{t("All projects")}</span>
					{cell("Can change", adminGroup)}
					{cell("Can read", viewerGroup)}
				</div>
				{projects.map(({ name }) => (
					<div key={name} className={line}>
						<span className="truncate">{name}</span>
						{cell("Can change", memberGroup(name))}
						{cell("Can read", projectViewerGroup(name))}
					</div>
				))}
			</div>
		</div>
	);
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
					...(item.role === "member"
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
								options={roles}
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
									item.project ?? (item.role === "member" ? "" : everyProject)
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
							row(
								draft.standard
									? { group: "", role: "member" }
									: { group: "", role: draft.rows.length ? "member" : "admin" },
							),
						],
					})
				}
			>
				{t(draft.standard ? "Add another group" : "Add a group")}
			</AddButton>
		</div>
	);
}

/** Projects whose members could reach the host, since nothing restricts their devices. */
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
				((access.standard && memberGroup(name)) ||
					access.rules.some(
						({ role, project }) => role === "member" && project === name,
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
							"Members of {names} and {count} more could take control of the host.",
							{ names, count: open.length - 3 },
						)
					: t("Members of {names} could take control of the host.", { names })}
			</span>
			<Info
				about="Unrestricted projects"
				page="reference/projects/#project-restrictions"
			>
				<p>
					{t(
						"A project without restrictions lets its members attach host disks or create privileged containers.",
					)}
				</p>
				<p>
					{t(
						"Set restricted to true on the project, or give the member role only to people you trust with the server.",
					)}
				</p>
			</Info>
		</p>
	);
}

function GroupsStep({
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
		<div className="space-y-6">
			<div>
				<span className="flex min-h-5 items-center gap-1.5 text-[13px] text-muted-foreground">
					{t("Group names")}
					<Info
						about="Group names"
						page="authorization/#scriptlet-authorization"
					>
						<strong>{t("Administrator")}</strong>
						<p>{t("Does everything, server settings included.")}</p>
						<strong>{t("Member")}</strong>
						<p>
							{t(
								"Works inside one project. Cannot change the project itself, its limits or the server.",
							)}
						</p>
						<strong>{t("Viewer")}</strong>
						<p>
							{t(
								"Reads only, without activity, consoles, files or values that may hold secrets.",
							)}
						</p>
						<p>{t("Anyone in none of these groups gets no access.")}</p>
					</Info>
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
									? [row({ group: "", role: "admin" })]
									: draft.rows,
						})
					}
				/>
			</div>
			{draft.standard && (
				<div className="space-y-3">
					<p className="text-sm">
						{t("Create the groups you need at your provider.")}{" "}
						<span className="text-muted-foreground">
							{t(
								"New projects follow the same names. Renaming a project changes the names it expects.",
							)}
						</span>
					</p>
					<StandardGroups projects={projects} />
				</div>
			)}
			<OwnGroups draft={draft} projects={projects} change={change} />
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
		</div>
	);
}

/** Answers what someone could do, with the rules the scriptlet applies. */
function AccessCheck({
	access,
	projects,
}: {
	access: GroupAccess;
	projects: Project[];
}) {
	const t = useT();
	const [text, setText] = useState("");
	const groups = text
		.split(",")
		.map((group) => group.trim())
		.filter(Boolean);
	const result = accessOf(
		access,
		groups,
		projects.map(({ name }) => name),
	);
	return (
		<Field label={t("Check a person")}>
			<Input
				aria-label={t("Groups of this person, separated by commas")}
				placeholder={t("Groups, separated by commas")}
				value={text}
				onChange={(event) => setText(event.target.value)}
			/>
			{groups.length > 0 && (
				<ul aria-live="polite" className="striped -mx-3 mt-2 text-sm">
					{result.everywhere && (
						<li className="flex justify-between gap-4 rounded-lg px-3 py-2">
							<span>{t("All projects")}</span>
							<span>{roleLabel(result.everywhere)}</span>
						</li>
					)}
					{result.projects.map(({ name, role }) => (
						<li
							key={name}
							className="flex justify-between gap-4 rounded-lg px-3 py-2"
						>
							<span className="min-w-0 truncate">{name}</span>
							<span>{roleLabel(role)}</span>
						</li>
					))}
					{!result.everywhere && !result.projects.length && (
						<li className="px-3 py-2">
							<Status status="Error">{t("No access")}</Status>
						</li>
					)}
				</ul>
			)}
		</Field>
	);
}

function Line({ label, children }: { label: ReactNode; children: ReactNode }) {
	return (
		<div className="grid gap-x-4 gap-y-0.5 rounded-lg px-3 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)]">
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
	const [step, setStep] = useState<Step>(active ? "review" : "provider");
	const [replace, setReplace] = useState(false);
	const [leaving, setLeaving] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const frame = useRef<HTMLDivElement>(null);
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

	const custom =
		readScriptlet(config["authorization.scriptlet"]).state === "custom";
	const shared = !active && sharesScriptlet(config);
	const missing = !isProvider(draft)
		? "provider"
		: !isGroupAccess(access)
			? "groups"
			: undefined;
	const ready =
		!missing && !shared && (!custom || replace) && (dirty || !active);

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
		try {
			await save();
			onReload();
		} catch (cause) {
			setError(message(cause));
		}
	};
	useSaveShortcut(
		() => void enable(),
		on && step === "review" && ready && !busy && (dirty || !active),
	);
	const open = (next: Step) => {
		setStep(next);
		frame.current?.scrollIntoView({ block: "nearest" });
	};
	const index = steps.findIndex(({ key }) => key === step);

	return (
		<div ref={frame} className="max-w-3xl space-y-6 px-3 pb-4">
			<nav aria-label={t("Setup")} className="tabs">
				{steps.map(({ key, label }, position) => (
					<button
						key={key}
						type="button"
						aria-current={key === step ? "step" : undefined}
						className={`tab ${key === step ? "active" : ""}`}
						onClick={() => open(key)}
					>
						<span className="mr-1.5 tabular-nums">{position + 1}</span>
						{t(label)}
					</button>
				))}
			</nav>
			{step === "provider" && <ProviderStep draft={draft} change={change} />}
			{step === "groups" && (
				<GroupsStep draft={draft} projects={projects} change={change} />
			)}
			{step === "review" && (
				<div className="space-y-6">
					<dl className="striped -mx-3 text-sm">
						<Line label={t("State")}>
							<Status status={on ? "Online" : "Disabled"}>
								{on ? t("On") : t("Off")}
							</Status>
						</Line>
						<Line label={t("Issuer")}>
							{cleanIssuer(draft.issuer) || t("Not set")}
						</Line>
						<Line label={t("Client ID")}>
							{draft.clientId.trim() || t("Not set")}
						</Line>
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
								claims: [access.claim, "email", "email_verified"]
									.filter(Boolean)
									.join(", "),
							})}
						</Line>
						<Line label={t("Groups")}>
							{[
								...(access.standard ? [t("Standard names")] : []),
								...access.rules.map(
									({ group, role, project }) =>
										`${group}: ${roleLabel(role)}${project ? ` (${project})` : ""}`,
								),
							].join(", ") || t("Not set")}
						</Line>
						<Line label={t("Certificates")}>{t("Unchanged")}</Line>
					</dl>
					<OpenProjects access={access} projects={projects} />
					<AccessCheck access={access} projects={projects} />
					{shared ? (
						<Announcement
							tone="warning"
							title={t("Certificates use the scriptlet too")}
							message={t(
								"Replacing it would lock them out. Give certificates and the Unix socket another route first.",
							)}
							actions={
								<button type="button" className="control" onClick={onAdvanced}>
									<AdvancedIcon className="size-4" />
									{t("Advanced settings")}
								</button>
							}
						/>
					) : (
						custom && (
							<Announcement
								tone="warning"
								title={t("A hand-written scriptlet is in place")}
								message={t("These settings replace it.")}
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
							/>
						)
					)}
					{server.auth_user_method === "oidc" && dirty && (
						<Note>
							{t(
								"You are signed in through the provider. Keep one of your own groups as administrator.",
							)}
						</Note>
					)}
					{missing && (
						<div className="flex flex-wrap items-center gap-3 text-sm">
							<span>
								{missing === "provider"
									? t("The provider is not complete.")
									: t("The groups are not complete.")}
							</span>
							<button
								type="button"
								className="control tinted"
								onClick={() => open(missing)}
							>
								{t("Complete")}
							</button>
						</div>
					)}
				</div>
			)}
			{error && (
				<Announcement
					title={t("Incus refused the settings")}
					message={error}
					actions={
						<button type="button" className="control" onClick={onReload}>
							{t("Reload")}
						</button>
					}
				/>
			)}
			<div className="flex flex-wrap items-center justify-end gap-2">
				{on && step === "review" && !dirty && (
					<button
						type="button"
						className="control mr-auto text-destructive!"
						onClick={() => setLeaving(true)}
					>
						{t("Turn off")}
					</button>
				)}
				{dirty && (
					<button
						type="button"
						className="control mr-auto"
						onClick={() => {
							setDraft(saved);
							setError(undefined);
						}}
					>
						{t("Discard")}
					</button>
				)}
				{index > 0 && (
					<button
						type="button"
						className="control"
						onClick={() => open(steps[index - 1].key)}
					>
						{t("Back")}
					</button>
				)}
				{step !== "review" ? (
					<button
						type="button"
						className="primary"
						onClick={() => open(steps[index + 1].key)}
					>
						{t("Next")}
					</button>
				) : (
					(dirty || !active) && (
						<button
							type="button"
							className="primary"
							disabled={!ready || busy}
							aria-busy={busy}
							onClick={() => void enable()}
						>
							<BusyLabel busy={busy}>{on ? t("Save") : t("Enable")}</BusyLabel>
							{on && <SaveKey />}
						</button>
					)
				)}
			</div>
			<UnsavedGuard dirty={dirty && !busy} onSave={ready ? save : undefined} />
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
