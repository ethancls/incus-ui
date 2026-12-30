// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { type FormEvent, useEffect, useState } from "react";
import { formatDate, formatDateTime, translate, useT } from "@/i18n";
import { message } from "@/instance/api";
import {
	AddButton,
	Checkbox,
	ConfirmDialog,
	Copy,
	Drawer,
	DrawerCancel,
	Glyph,
	Hint,
	Segmented,
} from "@/layout/controls";
import { type Column, DataTable } from "@/layout/data-table";
import {
	AclIcon,
	CertificateIcon,
	DeleteIcon,
	UploadIcon,
} from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
import { BusyLabel } from "@/layout/spinner";
import { UnsavedGuard } from "@/layout/unsaved";
import { Empty, LoadError, RefreshButton, Status } from "@/monitoring/panels";
import {
	type AccessData,
	addCertificate,
	type Certificate,
	createJoinToken,
	deleteCertificate,
	type JoinToken,
	readAccess,
	readCertificate,
	type ServerState,
	updateCertificate,
} from "./api";
import { certificateExpiry } from "./certificate";
import { ReplaceCertificate } from "./certificate-replace";
import { Field, Input, SkeletonLines, TextArea } from "./ui";
import { useLoaded } from "./use-loaded";

const short = (fingerprint: string) => fingerprint.slice(0, 12);

const isFingerprint = (value: string) => /^[0-9a-f]{40,}$/i.test(value);

const typeLabel = (type: string) =>
	type
		? translate(type.charAt(0).toUpperCase() + type.slice(1))
		: translate("None");

function methodLine(method: string | undefined) {
	switch (method) {
		case "tls":
			return translate("Signed in with a TLS certificate");
		case "oidc":
			return translate("Signed in with OpenID Connect");
		case "unix":
			return translate("Signed in from the local socket");
		case "metrics":
			return translate("Signed in with a metrics certificate");
		case undefined:
		case "":
			return translate("Signed in");
		default:
			return translate("Signed in with {method}", { method: method });
	}
}

function methodName(method: string) {
	switch (method) {
		case "tls":
			return "TLS";
		case "oidc":
			return translate("OpenID Connect");
		case "unix":
			return translate("Unix socket");
		default:
			return method;
	}
}

function Identity({
	server,
	loading,
}: {
	server?: ServerState;
	loading: boolean;
}) {
	const t = useT();
	if (loading) return <Skeleton className="h-4 w-64" />;
	if (!server) return null;
	const user = server.auth_user_name ?? "";
	const methods = server.auth_methods ?? [];
	return (
		<div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1 text-sm">
			<span className="flex min-w-0 items-center gap-2">
				<AclIcon className="size-4 shrink-0 text-muted-foreground" />
				<span className="truncate">{methodLine(server.auth_user_method)}</span>
			</span>
			{user && (
				<span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
					{t("User")}
					{isFingerprint(user) ? (
						<Copy mono value={user}>
							{short(user)}
						</Copy>
					) : (
						<span className="break-all">{user}</span>
					)}
				</span>
			)}
			{methods.length > 0 && (
				<span className="text-muted-foreground">
					{t("Accepted:")} {methods.map(methodName).join(", ")}
				</span>
			)}
		</div>
	);
}

function Expiry({ certificate }: { certificate: Certificate }) {
	const t = useT();
	const expiry = certificateExpiry(certificate.certificate);
	if (!expiry) return t("None");
	if (expiry.getTime() < Date.now())
		return <Status status="Error">{t("Expired")}</Status>;
	return (
		<span
			className="tabular-nums"
			title={formatDateTime(expiry, {
				dateStyle: "medium",
				timeStyle: "short",
			})}
		>
			{formatDate(expiry, { dateStyle: "medium" })}
		</span>
	);
}

type Scope = "all" | "some" | "";

function ProjectScope({
	projects,
	scope,
	onScope,
	selected,
	onSelected,
}: {
	projects: string[];
	scope: Scope;
	onScope(value: Scope): void;
	selected: ReadonlySet<string>;
	onSelected(value: ReadonlySet<string>): void;
}) {
	const t = useT();
	const toggle = (project: string, checked: boolean) => {
		const next = new Set(selected);
		if (checked) next.add(project);
		else next.delete(project);
		onSelected(next);
	};
	return (
		<div className="min-w-0 space-y-3">
			<span className="block text-[13px] text-muted-foreground">
				{t("Projects")}
			</span>
			<Segmented<Scope>
				label={t("Projects")}
				value={scope}
				onChange={onScope}
				choices={[
					{ value: "all", label: t("All projects") },
					{ value: "some", label: t("Some projects") },
				]}
			/>
			{scope === "some" &&
				(projects.length ? (
					<div className="flex flex-wrap gap-x-4 gap-y-2">
						{projects.map((project) => (
							<Checkbox
								key={project}
								label={project}
								checked={selected.has(project)}
								onChange={(checked) => toggle(project, checked)}
							/>
						))}
					</div>
				) : (
					<span className="text-muted-foreground">{t("No projects")}</span>
				))}
		</div>
	);
}

function AddCertificate({
	projects,
	onClose,
	onDone,
}: {
	projects: string[];
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	const [name, setName] = useState("");
	const [description, setDescription] = useState("");
	const [pem, setPem] = useState("");
	const [file, setFile] = useState<string>();
	const [scope, setScope] = useState<Scope>("");
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const dirty =
		name !== "" ||
		description !== "" ||
		pem !== "" ||
		scope !== "" ||
		selected.size > 0;
	const ready =
		!!name.trim() &&
		!!pem.trim() &&
		(scope === "all" || (scope === "some" && selected.size > 0));
	const persist = async () => {
		if (busy) return;
		if (!name.trim()) throw new Error(t("Name is required."));
		if (!pem.trim()) throw new Error(t("Certificate is required."));
		if (scope === "")
			throw new Error(t("Choose all projects or some projects."));
		if (scope === "some" && selected.size === 0)
			throw new Error(t("Choose at least one project."));
		setBusy(true);
		setError(undefined);
		try {
			await addCertificate({
				name: name.trim(),
				description: description.trim(),
				certificate: `${pem.trim()}\n`,
				restricted: scope === "some",
				projects:
					scope === "some"
						? [...selected].sort((a, b) => a.localeCompare(b))
						: [],
			});
		} catch (cause) {
			const reason = message(cause);
			setError(reason);
			setBusy(false);
			throw new Error(reason);
		}
	};
	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		try {
			await persist();
			onDone();
			onClose();
		} catch {
			// The message stays beside the form and in the leave prompt.
		}
	};
	return (
		<Drawer
			title={t("Add certificate")}
			open
			onClose={onClose}
			dirty={dirty}
			onSave={persist}
		>
			<form
				className="flex min-h-full flex-col gap-4 text-sm"
				onSubmit={submit}
			>
				<div className="space-y-3">
					<Field label={t("Name")}>
						<Input
							aria-label={t("Name")}
							required
							value={name}
							onChange={(event) => setName(event.target.value)}
						/>
					</Field>
					<Field label={t("Description")}>
						<Input
							aria-label={t("Description")}
							value={description}
							onChange={(event) => setDescription(event.target.value)}
						/>
					</Field>
					<ProjectScope
						projects={projects}
						scope={scope}
						onScope={setScope}
						selected={selected}
						onSelected={setSelected}
					/>
					<Field label={t("Certificate")}>
						<TextArea
							aria-label={t("Certificate")}
							required
							rows={5}
							value={pem}
							placeholder="-----BEGIN CERTIFICATE-----"
							className="min-h-36"
							onChange={(event) => {
								setPem(event.target.value);
								setFile(undefined);
							}}
						/>
					</Field>
					<label className="control w-fit max-w-full cursor-pointer">
						<UploadIcon className="size-4 shrink-0 text-muted-foreground" />
						<span className="truncate">{file ?? "Upload file"}</span>
						<input
							type="file"
							aria-label={t("Upload certificate file")}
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
				</div>
				{error && (
					<p role="alert" className="break-words text-destructive">
						{error}
					</p>
				)}
				<div className="sticky bottom-0 mt-auto flex justify-end gap-2 bg-popover pt-2">
					<DrawerCancel />
					<button
						type="submit"
						disabled={busy || !ready}
						aria-busy={busy}
						className="primary disabled:opacity-50"
					>
						<BusyLabel busy={busy}>{t("Add")}</BusyLabel>
					</button>
				</div>
			</form>
		</Drawer>
	);
}

function JoinTokenDrawer({
	projects,
	onClose,
}: {
	projects: string[];
	onClose(): void;
}) {
	const t = useT();
	const [name, setName] = useState("");
	const [scope, setScope] = useState<Scope>("");
	const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
	const [join, setJoin] = useState<JoinToken>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const ready =
		!!name.trim() &&
		(scope === "all" || (scope === "some" && selected.size > 0));
	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (busy || !ready) return;
		setBusy(true);
		setError(undefined);
		try {
			setJoin(
				await createJoinToken(
					name.trim(),
					scope === "some",
					scope === "some"
						? [...selected].sort((a, b) => a.localeCompare(b))
						: [],
				),
			);
		} catch (cause) {
			setError(message(cause));
		}
		setBusy(false);
	};
	return (
		<Drawer
			title={t("Create join token")}
			open
			onClose={onClose}
			dirty={!join && name !== ""}
		>
			{join ? (
				<div className="space-y-4 text-sm">
					<Field label={t("Run on the client")}>
						<div className="max-h-40 overflow-y-auto font-mono text-[13px]">
							<Copy value={join.command} />
						</div>
					</Field>
					<Field label={t("Join token, shown once")}>
						<div className="max-h-40 overflow-y-auto font-mono text-[13px]">
							<Copy value={join.token} />
						</div>
					</Field>
					<div className="flex justify-end">
						<DrawerCancel>{t("Done")}</DrawerCancel>
					</div>
				</div>
			) : (
				<form
					className="flex min-h-full flex-col gap-4 text-sm"
					onSubmit={submit}
				>
					<div className="space-y-3">
						<Field label={t("Name")}>
							<Input
								aria-label={t("Name")}
								required
								value={name}
								onChange={(event) => setName(event.target.value)}
							/>
						</Field>
						<ProjectScope
							projects={projects}
							scope={scope}
							onScope={setScope}
							selected={selected}
							onSelected={setSelected}
						/>
					</div>
					{error && (
						<p role="alert" className="break-words text-destructive">
							{error}
						</p>
					)}
					<div className="sticky bottom-0 mt-auto flex justify-end gap-2 bg-popover pt-2">
						<DrawerCancel />
						<button
							type="submit"
							disabled={busy || !ready}
							aria-busy={busy}
							className="primary disabled:opacity-50"
						>
							<BusyLabel busy={busy}>{t("Create token")}</BusyLabel>
						</button>
					</div>
				</form>
			)}
		</Drawer>
	);
}

function EditCertificate({
	certificate: initial,
	projects,
	onClose,
	onDone,
}: {
	certificate: Certificate;
	projects: string[];
	onClose(): void;
	onDone(): void;
}) {
	const t = useT();
	const [loaded, setLoaded] = useState<{
		certificate: Certificate;
		etag: string;
	}>();
	const [loadError, setLoadError] = useState<string>();
	const [name, setName] = useState(initial.name ?? "");
	const [description, setDescription] = useState(initial.description ?? "");
	const [restricted, setRestricted] = useState(initial.restricted);
	const [selected, setSelected] = useState<ReadonlySet<string>>(
		new Set(initial.projects ?? []),
	);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	useEffect(() => {
		const abort = new AbortController();
		readCertificate(initial.fingerprint, abort.signal).then(
			({ data, etag }) => {
				if (abort.signal.aborted) return;
				setLoaded({ certificate: data, etag });
				setName(data.name ?? "");
				setDescription(data.description ?? "");
				setRestricted(data.restricted);
				setSelected(new Set(data.projects ?? []));
			},
			(cause) => {
				if (!abort.signal.aborted) setLoadError(message(cause));
			},
		);
		return () => abort.abort();
	}, [initial.fingerprint]);
	const base = loaded?.certificate;
	const available = [
		...new Set([
			...projects,
			...(base?.projects ?? []),
			...(initial.projects ?? []),
		]),
	].sort((a, b) => a.localeCompare(b));
	const sameProjects = (chosen: ReadonlySet<string>, current: string[]) =>
		chosen.size === new Set(current).size &&
		current.every((project) => chosen.has(project));
	const dirty =
		!!base &&
		(name !== (base.name ?? "") ||
			description !== (base.description ?? "") ||
			restricted !== base.restricted ||
			(restricted && !sameProjects(selected, base.projects ?? [])));
	const toggle = (project: string, checked: boolean) =>
		setSelected((current) => {
			const next = new Set(current);
			if (checked) next.add(project);
			else next.delete(project);
			return next;
		});
	const save = async () => {
		if (!loaded) return { ok: false as const, reason: t("Still loading.") };
		if (!name.trim()) {
			const reason = t("Name is required.");
			setError(reason);
			return { ok: false as const, reason };
		}
		if (!dirty) return { ok: true as const };
		setBusy(true);
		setError(undefined);
		try {
			await updateCertificate(
				initial.fingerprint,
				{
					name: name.trim(),
					description: description.trim(),
					restricted,
					projects: restricted
						? [...selected].sort((a, b) => a.localeCompare(b))
						: [],
				},
				loaded.etag,
			);
			return { ok: true as const };
		} catch (cause) {
			const reason = message(cause);
			setError(reason);
			setBusy(false);
			return { ok: false as const, reason };
		}
	};
	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (busy) return;
		const result = await save();
		if (!result.ok) return;
		onDone();
		onClose();
	};
	return (
		<>
			<Drawer
				title={t("Edit {value}", {
					value: initial.name || short(initial.fingerprint),
				})}
				open
				onClose={onClose}
				dirty={!!dirty}
				onSave={async () => {
					const result = await save();
					if (!result.ok) throw new Error(result.reason);
					onDone();
					return true;
				}}
			>
				{loadError ? (
					<p role="alert" className="break-words text-destructive">
						{loadError}
					</p>
				) : !loaded ? (
					<SkeletonLines />
				) : (
					<>
						<form
							className="flex min-h-full flex-col gap-4 text-sm"
							onSubmit={submit}
						>
							<div className="space-y-3">
								<Field label={t("Name")}>
									<Input
										aria-label={t("Name")}
										required
										value={name}
										onChange={(event) => setName(event.target.value)}
									/>
								</Field>
								<Field label={t("Description")}>
									<Input
										aria-label={t("Description")}
										value={description}
										onChange={(event) => setDescription(event.target.value)}
									/>
								</Field>
								<div className="min-w-0 space-y-3">
									<Checkbox
										label={t("Restrict to projects")}
										checked={restricted}
										onChange={setRestricted}
									/>
									{restricted && (
										<div className="flex flex-wrap gap-x-4 gap-y-2">
											{available.length ? (
												available.map((project) => (
													<Checkbox
														key={project}
														label={project}
														checked={selected.has(project)}
														onChange={(checked) => toggle(project, checked)}
													/>
												))
											) : (
												<span className="text-muted-foreground">
													{t("No projects")}
												</span>
											)}
										</div>
									)}
								</div>
							</div>
							{error && (
								<p role="alert" className="break-words text-destructive">
									{error}
								</p>
							)}
							<div className="sticky bottom-0 mt-auto flex justify-end gap-2 bg-popover pt-2">
								<DrawerCancel />
								{dirty && (
									<button
										type="submit"
										disabled={busy || !name.trim()}
										aria-busy={busy}
										className="primary disabled:opacity-50"
									>
										<BusyLabel busy={busy}>{t("Save")}</BusyLabel>
									</button>
								)}
							</div>
						</form>
						{base?.type === "client" && (
							<ReplaceCertificate
								fingerprint={initial.fingerprint}
								etag={loaded.etag}
								change={{
									name: name.trim(),
									description: description.trim(),
									restricted,
									projects: restricted
										? [...selected].sort((a, b) => a.localeCompare(b))
										: [],
									type: base.type,
								}}
								onDone={() => {
									onDone();
									onClose();
								}}
							/>
						)}
					</>
				)}
			</Drawer>
			<UnsavedGuard
				dirty={!!dirty}
				onSave={async () => {
					const result = await save();
					if (!result.ok) throw new Error(result.reason);
					onDone();
					return true;
				}}
			/>
		</>
	);
}

function certificateColumns(
	open: (certificate: Certificate) => void,
): Column<Certificate>[] {
	return [
		{
			key: "name",
			label: "Name",
			value: ({ name }) => name,
			cell: (certificate) => (
				<button
					type="button"
					className="item-link"
					onClick={() => open(certificate)}
				>
					{certificate.name || short(certificate.fingerprint)}
					<Glyph name="open" />
				</button>
			),
		},
		{
			key: "type",
			label: "Type",
			value: ({ type }) => type,
			cell: ({ type }) => typeLabel(type),
		},
		{
			key: "fingerprint",
			label: "Fingerprint",
			value: ({ fingerprint }) => fingerprint,
			cell: ({ fingerprint }) => (
				<Copy mono value={fingerprint}>
					{short(fingerprint)}
				</Copy>
			),
		},
		{
			key: "projects",
			label: "Projects",
			value: ({ restricted, projects }) =>
				restricted
					? projects?.join(", ") || translate("None")
					: translate("All"),
			cell: ({ restricted, projects }) => {
				if (!restricted)
					return (
						<span className="text-muted-foreground">{translate("All")}</span>
					);
				return projects?.length ? (
					projects.join(", ")
				) : (
					<span className="text-muted-foreground">{translate("None")}</span>
				);
			},
		},
		{
			key: "description",
			label: "Description",
			value: ({ description }) => description || undefined,
		},
		{
			key: "expires",
			label: "Expires",
			value: (certificate) =>
				certificateExpiry(certificate.certificate)?.getTime(),
			cell: (certificate) => <Expiry certificate={certificate} />,
		},
	];
}

export function AccessPage() {
	const t = useT();
	const { data, error, refresh } = useLoaded<AccessData>(readAccess);
	const [adding, setAdding] = useState(false);
	const [tokenOpen, setTokenOpen] = useState(false);
	const [editing, setEditing] = useState<Certificate>();
	const [revoking, setRevoking] = useState<Certificate>();
	const current =
		data?.server.auth_user_method === "tls"
			? data.server.auth_user_name
			: undefined;
	const columns = certificateColumns(setEditing);
	const revokeName = revoking
		? revoking.name || short(revoking.fingerprint)
		: "";
	return (
		<>
			<PageHeader title={t("Access")}>
				<RefreshButton onRefresh={refresh} />
			</PageHeader>
			<div className="space-y-4">
				{error && (
					<LoadError message={error} stale={!!data} onRetry={refresh} />
				)}
				<div className="flex flex-wrap items-center justify-between gap-3 px-3">
					<Identity server={data?.server} loading={!data && !error} />
					<div className="flex flex-wrap items-center gap-2">
						<button
							type="button"
							className="control"
							onClick={() => setTokenOpen(true)}
						>
							{t("Join token")}
						</button>
						<button
							type="button"
							className="primary"
							onClick={() => setAdding(true)}
						>
							<CertificateIcon className="size-4 shrink-0" />
							{t("Add certificate")}
						</button>
					</div>
				</div>
				{(data || !error) && (
					<DataTable
						label={t("Certificates")}
						loading={!data}
						reveal
						empty={
							<Empty
								icon={CertificateIcon}
								action={
									<AddButton onClick={() => setAdding(true)}>
										{t("Add certificate")}
									</AddButton>
								}
							>
								{t("No certificates yet")}
							</Empty>
						}
						rows={data?.certificates ?? []}
						columns={columns}
						rowKey={({ fingerprint }) => fingerprint}
						rowLabel={({ name, fingerprint }) => name || short(fingerprint)}
						actions={(certificate) => (
							<div className="flex items-center justify-end gap-2">
								{certificate.fingerprint === current && (
									<span className="text-[13px] text-muted-foreground">
										{t("This session")}
									</span>
								)}
								<Hint text={t("Revoke")}>
									<button
										type="button"
										aria-label={t("Revoke {value}", {
											value: certificate.name || short(certificate.fingerprint),
										})}
										className="icon-button pointer-coarse:size-11 hover:text-destructive!"
										onClick={() => setRevoking(certificate)}
									>
										<DeleteIcon className="size-4" />
									</button>
								</Hint>
							</div>
						)}
					/>
				)}
			</div>
			{adding && (
				<AddCertificate
					projects={data?.projects ?? []}
					onClose={() => setAdding(false)}
					onDone={refresh}
				/>
			)}
			{tokenOpen && (
				<JoinTokenDrawer
					projects={data?.projects ?? []}
					onClose={() => setTokenOpen(false)}
				/>
			)}
			{editing && (
				<EditCertificate
					key={editing.fingerprint}
					certificate={editing}
					projects={data?.projects ?? []}
					onClose={() => setEditing(undefined)}
					onDone={refresh}
				/>
			)}
			{revoking && (
				<ConfirmDialog
					title={t("Revoke {revokeName}?", { revokeName: revokeName })}
					submit={t("Revoke")}
					onClose={() => setRevoking(undefined)}
					onConfirm={async () => {
						await deleteCertificate(revoking.fingerprint);
						refresh();
					}}
				>
					<p>
						{revoking.fingerprint === current
							? t(
									"Clients using this certificate will lose access, including this session.",
								)
							: t("Clients using this certificate will lose access.")}
					</p>
				</ConfirmDialog>
			)}
		</>
	);
}
