// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Skeleton } from "@hyecompany/vem-ui";
import { type FormEvent, useEffect, useState } from "react";
import { message } from "@/instance/api";
import {
	AddButton,
	Checkbox,
	Copy,
	Drawer,
	Glyph,
	Hint,
} from "@/layout/controls";
import { type Column, DataTable } from "@/layout/data-table";
import {
	AclIcon,
	CertificateIcon,
	DeleteIcon,
	UploadIcon,
} from "@/layout/icons";
import { PageHeader } from "@/layout/page-header";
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
import { ConfirmDialog, Field, Input, SkeletonLines, TextArea } from "./ui";
import { useLoaded } from "./use-loaded";

const short = (fingerprint: string) => fingerprint.slice(0, 12);

const isFingerprint = (value: string) => /^[0-9a-f]{40,}$/i.test(value);

const typeLabel = (type: string) =>
	type ? type.charAt(0).toUpperCase() + type.slice(1) : "None";

function methodLine(method: string | undefined) {
	switch (method) {
		case "tls":
			return "Signed in with a TLS certificate";
		case "oidc":
			return "Signed in with OpenID Connect";
		case "unix":
			return "Signed in from the local socket";
		case "metrics":
			return "Signed in with a metrics certificate";
		case undefined:
		case "":
			return "Signed in";
		default:
			return `Signed in with ${method}`;
	}
}

function methodName(method: string) {
	switch (method) {
		case "tls":
			return "TLS";
		case "oidc":
			return "OpenID Connect";
		case "unix":
			return "Unix socket";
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
				<span className="text-muted-foreground">
					User{" "}
					{isFingerprint(user) ? (
						<Copy value={user}>{short(user)}</Copy>
					) : (
						<span className="break-all">{user}</span>
					)}
				</span>
			)}
			{methods.length > 0 && (
				<span className="text-muted-foreground">
					Accepted: {methods.map(methodName).join(", ")}
				</span>
			)}
		</div>
	);
}

function Expiry({ certificate }: { certificate: Certificate }) {
	const expiry = certificateExpiry(certificate.certificate);
	if (!expiry) return "None";
	if (expiry.getTime() < Date.now())
		return <Status status="Error">Expired</Status>;
	return (
		<span
			className="tabular-nums"
			title={expiry.toLocaleString([], {
				dateStyle: "medium",
				timeStyle: "short",
			})}
		>
			{expiry.toLocaleDateString([], { dateStyle: "medium" })}
		</span>
	);
}

function AddCertificate({
	onClose,
	onDone,
}: {
	onClose(): void;
	onDone(): void;
}) {
	const [name, setName] = useState("");
	const [description, setDescription] = useState("");
	const [pem, setPem] = useState("");
	const [file, setFile] = useState<string>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (busy || !name.trim() || !pem.trim()) return;
		setBusy(true);
		setError(undefined);
		try {
			await addCertificate({
				name: name.trim(),
				description: description.trim(),
				certificate: `${pem.trim()}\n`,
			});
			onDone();
			onClose();
		} catch (cause) {
			setError(message(cause));
			setBusy(false);
		}
	};
	return (
		<Drawer title="Add certificate" open onClose={onClose}>
			<form
				className="flex min-h-full flex-col gap-4 text-sm"
				onSubmit={submit}
			>
				<div className="space-y-3">
					<Field label="Name">
						<Input
							aria-label="Name"
							required
							value={name}
							onChange={(event) => setName(event.target.value)}
						/>
					</Field>
					<Field label="Description">
						<Input
							aria-label="Description"
							value={description}
							onChange={(event) => setDescription(event.target.value)}
						/>
					</Field>
					<Field label="Certificate">
						<TextArea
							aria-label="Certificate"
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
							aria-label="Upload certificate file"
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
					<button type="button" className="control" onClick={onClose}>
						Cancel
					</button>
					<button
						type="submit"
						disabled={busy || !name.trim() || !pem.trim()}
						className="primary disabled:opacity-50"
					>
						<span className={busy ? "animate-pulse" : ""}>Add</span>
					</button>
				</div>
			</form>
		</Drawer>
	);
}

function JoinTokenDrawer({ onClose }: { onClose(): void }) {
	const [name, setName] = useState("");
	const [join, setJoin] = useState<JoinToken>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (busy || !name.trim()) return;
		setBusy(true);
		setError(undefined);
		try {
			setJoin(await createJoinToken(name.trim()));
		} catch (cause) {
			setError(message(cause));
		}
		setBusy(false);
	};
	return (
		<Drawer title="Create join token" open onClose={onClose}>
			{join ? (
				<div className="space-y-4 text-sm">
					<Field label="Run on the client">
						<div className="max-h-40 overflow-y-auto font-mono text-[13px]">
							<Copy value={join.command} />
						</div>
					</Field>
					<Field label="Join token, shown once">
						<div className="max-h-40 overflow-y-auto font-mono text-[13px]">
							<Copy value={join.token} />
						</div>
					</Field>
					<div className="flex justify-end">
						<button type="button" className="control" onClick={onClose}>
							Done
						</button>
					</div>
				</div>
			) : (
				<form
					className="flex min-h-full flex-col gap-4 text-sm"
					onSubmit={submit}
				>
					<div className="space-y-3">
						<Field label="Name">
							<Input
								aria-label="Name"
								required
								value={name}
								onChange={(event) => setName(event.target.value)}
							/>
						</Field>
					</div>
					{error && (
						<p role="alert" className="break-words text-destructive">
							{error}
						</p>
					)}
					<div className="sticky bottom-0 mt-auto flex justify-end gap-2 bg-popover pt-2">
						<button type="button" className="control" onClick={onClose}>
							Cancel
						</button>
						<button
							type="submit"
							disabled={busy || !name.trim()}
							className="primary disabled:opacity-50"
						>
							<span className={busy ? "animate-pulse" : ""}>Create token</span>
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
		if (!loaded) return { ok: false as const, reason: "Still loading." };
		if (!name.trim()) {
			const reason = "Name is required.";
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
				title={`Edit ${initial.name || short(initial.fingerprint)}`}
				open
				onClose={onClose}
			>
				{loadError ? (
					<p role="alert" className="break-words text-destructive">
						{loadError}
					</p>
				) : !loaded ? (
					<SkeletonLines />
				) : (
					<form
						className="flex min-h-full flex-col gap-4 text-sm"
						onSubmit={submit}
					>
						<div className="space-y-3">
							<Field label="Name">
								<Input
									aria-label="Name"
									required
									value={name}
									onChange={(event) => setName(event.target.value)}
								/>
							</Field>
							<Field label="Description">
								<Input
									aria-label="Description"
									value={description}
									onChange={(event) => setDescription(event.target.value)}
								/>
							</Field>
							<div className="min-w-0 space-y-3">
								<Checkbox
									label="Restrict to projects"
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
											<span className="text-muted-foreground">No projects</span>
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
							<button type="button" className="control" onClick={onClose}>
								Cancel
							</button>
							{dirty && (
								<button
									type="submit"
									disabled={busy || !name.trim()}
									className="primary disabled:opacity-50"
								>
									<span className={busy ? "animate-pulse" : ""}>Save</span>
								</button>
							)}
						</div>
					</form>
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
				<Copy value={fingerprint}>{short(fingerprint)}</Copy>
			),
		},
		{
			key: "projects",
			label: "Projects",
			value: ({ restricted, projects }) =>
				restricted ? projects?.join(", ") || "None" : "All",
			cell: ({ restricted, projects }) => {
				if (!restricted)
					return <span className="text-muted-foreground">All</span>;
				return projects?.length ? (
					projects.join(", ")
				) : (
					<span className="text-muted-foreground">None</span>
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
			<PageHeader title="Access">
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
							Join token
						</button>
						<button
							type="button"
							className="primary"
							onClick={() => setAdding(true)}
						>
							<Glyph name="add" />
							Add certificate
						</button>
					</div>
				</div>
				{(data || !error) && (
					<DataTable
						label="Certificates"
						loading={!data}
						empty={
							<Empty
								icon={CertificateIcon}
								action={
									<AddButton onClick={() => setAdding(true)}>
										Add certificate
									</AddButton>
								}
							>
								No certificates yet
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
										This session
									</span>
								)}
								<Hint text="Revoke">
									<button
										type="button"
										aria-label={`Revoke ${certificate.name || short(certificate.fingerprint)}`}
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
				<AddCertificate onClose={() => setAdding(false)} onDone={refresh} />
			)}
			{tokenOpen && <JoinTokenDrawer onClose={() => setTokenOpen(false)} />}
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
					title={`Revoke ${revokeName}?`}
					submit="Revoke"
					onClose={() => setRevoking(undefined)}
					onConfirm={async () => {
						await deleteCertificate(revoking.fingerprint);
						refresh();
					}}
				>
					<p>
						Clients using this certificate will lose access
						{revoking.fingerprint === current ? ", including this session" : ""}
						.
					</p>
				</ConfirmDialog>
			)}
		</>
	);
}
