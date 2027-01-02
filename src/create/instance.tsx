// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { TargetSelect } from "@/cluster/location";
import { useT } from "@/i18n";
import { Checkbox, Info } from "@/layout/controls";
import { readResources } from "@/monitoring/api";
import { formatBytes } from "@/monitoring/format";
import { type Image, readIsos, type Volume } from "../resources/api.ts";
import { create, path, upload, useList } from "./api.ts";
import { Choices } from "./choices.tsx";
import {
	compact,
	gibibytes,
	NAME,
	NAME_HINT,
	type Profile,
	useLead,
	useNetworks,
	usePools,
} from "./common.ts";
import {
	Advanced,
	Choose,
	Field,
	FileDrop,
	Form,
	Input,
	Label,
	NameInput,
	NumberInput,
	Row,
	TextArea,
	useProject,
} from "./form.tsx";
import {
	ImagePicker,
	remoteOptions,
	useRemoteImages,
} from "./image-picker.tsx";
import { IMAGE_SERVER, type InstanceType } from "./remote-images.ts";
import { useEnvironment } from "./server.ts";
import { useCreatePresets } from "./store.ts";

type Source = "remote" | "local" | "iso" | "backup";

function useIsos(project: string, refresh = "") {
	const [isos, setIsos] = useState<Volume[]>();
	// biome-ignore lint/correctness/useExhaustiveDependencies: reload when an ISO just came back from the import form.
	useEffect(() => {
		const abort = new AbortController();
		setIsos(undefined);
		readIsos({ project }, abort.signal).then(
			(found) => !abort.signal.aborted && setIsos(found),
			() => !abort.signal.aborted && setIsos([]),
		);
		return () => abort.abort();
	}, [project, refresh]);
	return isos;
}

export function InstanceForm({ initialType }: { initialType?: InstanceType }) {
	const t = useT();
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [name, setName] = useState("");
	const [target, setTarget] = useState("");
	const [type, setType] = useState<InstanceType>(initialType ?? "container");
	const presets = useCreatePresets();
	const presetSource = presets?.source;
	const presetIso = presets?.iso;
	const [source, setSource] = useState<Source>(presetSource ?? "remote");
	const [image, setImage] = useState("");
	const [iso, setIso] = useState("");
	const [file, setFile] = useState<File>();
	const [chosen, setChosen] = useState<string[]>(["default"]);
	const [cpu, setCpu] = useState("");
	const [memory, setMemory] = useState("");
	const [size, setSize] = useState("");
	const [pool, setPool] = useState("");
	const [network, setNetwork] = useState("profile");
	const [start, setStart] = useState(true);
	const [userData, setUserData] = useState("");
	const [description, setDescription] = useState("");
	const [secureBoot, setSecureBoot] = useState(true);

	const [host, setHost] = useState<{ cpu: number; memory: number }>();
	useEffect(() => {
		const abort = new AbortController();
		readResources(abort.signal).then(
			(resources) =>
				!abort.signal.aborted &&
				setHost({
					cpu: resources.cpu.total,
					memory: resources.memory.total,
				}),
			() => undefined,
		);
		return () => abort.abort();
	}, []);
	const environment = useEnvironment();
	const remote = useRemoteImages(environment?.architectures?.[0]);
	const local = useList<Image>(path(["images"], { recursion: "1", project }));
	const isos = useIsos(project, presetIso);
	const profiles = useList<Profile>(
		path(["profiles"], { recursion: "1", project }),
	).data;
	const pools = usePools().data;
	const networks = useNetworks(project).data?.filter((item) => item.managed);

	const options =
		source === "remote"
			? remoteOptions(remote.data, type)
			: local.data
					?.filter((item) => item.type === type)
					.map((item) => ({
						id: item.fingerprint,
						os: item.properties?.os,
						name:
							item.aliases?.[0]?.name ||
							item.properties?.description ||
							item.fingerprint.slice(0, 12),
						note: formatBytes(item.size),
					}));

	const selected = profiles?.filter((item) => chosen.includes(item.name)) ?? [];
	const inherited: Record<string, Record<string, string>> = Object.assign(
		{},
		...selected.map((item) => item.devices),
	);
	const root = Object.entries(inherited).find(
		([, device]) => device.type === "disk" && device.path === "/",
	);
	const nic = Object.entries(inherited).find(
		([, device]) => device.type === "nic",
	);
	const rootPool = pool || (root ? "profile" : (pools?.[0]?.name ?? ""));
	const poolName = rootPool === "profile" ? root?.[1].pool : rootPool;
	const backupPool = pool || (pools?.[0]?.name ?? "");

	const changeType = (next: InstanceType) => {
		setType(next);
		setImage("");
		if (next === "container" && source === "iso") setSource("remote");
	};
	useEffect(() => {
		if (!presetIso) return;
		setType("virtual-machine");
		setSource("iso");
		setImage("");
		setIso(presetIso);
	}, [presetIso]);
	useEffect(() => {
		if (!initialType) return;
		setType(initialType);
		setImage("");
		if (initialType === "container")
			setSource((current) => (current === "iso" ? "remote" : current));
	}, [initialType]);

	const picked = options?.find((item) => item.id === image);
	const summary: [string, string | undefined][] =
		source === "backup"
			? [
					["Name", name],
					["Backup file", file?.name],
					["Storage pool", backupPool],
					["Project", project],
				]
			: [
					["Name", name],
					[
						"Type",
						type === "container" ? t("Container") : t("Virtual machine"),
					],
					[
						"Image",
						source === "iso"
							? iso.split("/")[1]
							: picked && [picked.name, picked.note].filter(Boolean).join(" "),
					],
					["Processor threads", cpu || t("Default")],
					[
						"Memory",
						memory ? t("{memory} GiB", { memory: memory }) : t("Default"),
					],
					[
						"Root disk",
						[size && t("{size} GiB", { size: size }), poolName]
							.filter(Boolean)
							.join(t(" on ")) || t("Default"),
					],
					[
						"Network",
						(network && network !== "profile" ? network : nic?.[1].network) ||
							nic?.[1].parent ||
							t("None"),
					],
					["Project", project],
				];

	return (
		<Form
			name={name}
			work={source === "backup" ? "import" : "create"}
			aside={
				<dl className="space-y-2">
					{summary.map(([label, value]) => (
						<div key={label} className="flex justify-between gap-3">
							<dt className="text-muted-foreground">{t(label)}</dt>
							<dd className="min-w-0 truncate text-right tabular-nums">
								{value || t("None")}
							</dd>
						</div>
					))}
				</dl>
			}
			submit={async (report, signal) => {
				if (source === "backup") {
					if (!file) throw new Error(t("Choose a backup file."));
					await upload(
						path(["instances"], { project }),
						file,
						{
							"Content-Type": "application/octet-stream",
							"X-Incus-name": name,
							...(backupPool && { "X-Incus-pool": backupPool }),
						},
						report,
						signal,
					);
					return () => lead(project, `instances/${project}/${name}`);
				}
				if (source !== "iso" && !options?.some((item) => item.id === image))
					throw new Error(t("Choose an image."));
				const volume = isos?.find(
					(item) => `${item.pool}/${item.name}` === iso,
				);
				if (source === "iso" && !volume) throw new Error(t("Choose an ISO."));
				const devices: Record<string, Record<string, string>> = {};
				if (size || (rootPool && rootPool !== "profile"))
					devices[root?.[0] ?? "root"] = compact({
						...root?.[1],
						type: "disk",
						path: "/",
						pool: poolName,
						size: gibibytes(size) ?? root?.[1].size,
					});
				if (network && network !== "profile") {
					const device = nic?.[0] ?? "eth0";
					devices[device] = { type: "nic", name: device, network };
				}
				if (volume)
					devices.iso = {
						type: "disk",
						pool: volume.pool,
						source: volume.name,
						"boot.priority": "10",
					};
				await create(
					path(["instances"], { project, target: target || undefined }),
					{
						name,
						type,
						description,
						start,
						profiles: selected.map((item) => item.name),
						config: compact({
							"limits.cpu": cpu,
							"limits.memory": gibibytes(memory),
							"cloud-init.user-data": source === "iso" ? "" : userData,
							"security.secureboot":
								type === "virtual-machine" && !secureBoot ? "false" : "",
						}),
						devices,
						source:
							source === "iso"
								? { type: "none" }
								: source === "local"
									? { type: "image", fingerprint: image }
									: {
											type: "image",
											mode: "pull",
											protocol: "simplestreams",
											server: IMAGE_SERVER,
											alias: image,
										},
					},
					report,
				);
				return () => lead(project, `instances/${project}/${name}`);
			}}
		>
			<Field label={t("Name")}>
				<NameInput
					pattern={NAME}
					data-hint={t(NAME_HINT)}
					maxLength={63}
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field>
			{source !== "backup" && (
				<div>
					<Label
						info={
							<Info about="instance types" page="explanation/instances/">
								<p>
									<strong>{t("Container")}</strong>
									{t(
										"Shares the host kernel. Light, starts in a second, and runs programs directly.",
									)}
								</p>
								<p>
									<strong>{t("Virtual machine")}</strong>
									{t(
										"Runs its own kernel inside an emulated computer. Heavier, and boots like a real machine.",
									)}
								</p>
							</Info>
						}
					>
						{t("Type")}
					</Label>
					<Choices
						label={t("Type")}
						value={type}
						onChange={changeType}
						options={[
							{ key: "container", label: "Container" },
							{ key: "virtual-machine", label: t("Virtual machine") },
						]}
					/>
				</div>
			)}
			<div className="space-y-2">
				<Choices
					label={t("Source")}
					value={source}
					onChange={(next) => {
						setSource(next);
						setImage("");
					}}
					options={[
						{ key: "remote", label: t("Public images") },
						{ key: "local", label: t("Local images") },
						...(type === "virtual-machine"
							? [{ key: "iso" as const, label: "ISO" }]
							: []),
						{ key: "backup" as const, label: t("Backup") },
					]}
				/>
				{source === "backup" ? (
					<FileDrop
						label={t("Backup file")}
						accept=".tar.gz,.tgz,.tar,.gz,.xz,.zst"
						file={file}
						onFile={setFile}
					/>
				) : source === "iso" ? (
					<div className="space-y-2">
						<Choose
							label={t("Installation disc")}
							placeholder={
								isos?.length === 0 ? t("No ISO in this project") : t("Select")
							}
							value={iso}
							onChange={setIso}
							options={isos?.map((volume) => ({
								value: `${volume.pool}/${volume.name}`,
								label: volume.name,
								detail: volume.pool,
							}))}
						/>
						{isos?.length === 0 && (
							<p className="text-[13px] text-muted-foreground">
								<Link
									to="/new/$kind"
									params={{ kind: "iso" }}
									search={
										{
											project,
											pool: rootPool === "profile" ? undefined : rootPool,
											from: "instance",
										} as never
									}
									className="text-primary underline-offset-4 hover:underline"
								>
									{t("Import an ISO image")}
								</Link>
							</p>
						)}
					</div>
				) : (
					<ImagePicker
						options={options}
						remote={source === "remote"}
						error={source === "remote" ? remote.error : local.error}
						value={image}
						onChange={setImage}
					/>
				)}
			</div>
			{projectField}
			{source === "backup" ? (
				<Choose
					label={t("Storage pool")}
					value={backupPool}
					onChange={setPool}
					options={(pools ?? []).map(({ name }) => ({
						value: name,
						label: name,
					}))}
				/>
			) : (
				<TargetSelect value={target} onChange={setTarget} />
			)}
			{source !== "backup" && (
				<fieldset>
					<legend className="sr-only">{t("Profiles")}</legend>
					<Label
						info={
							<Info about="profiles" page="profiles/">
								{t(
									"A profile is a set of options and devices applied to instances, in order.",
								)}
							</Info>
						}
					>
						{t("Profiles")}
					</Label>
					<div className="flex flex-wrap gap-x-4 gap-y-2 py-1">
						{profiles?.map((item) => (
							<Checkbox
								key={item.name}
								label={item.name}
								checked={chosen.includes(item.name)}
								onChange={(checked) =>
									setChosen((current) =>
										checked
											? [...current, item.name]
											: current.filter((other) => other !== item.name),
									)
								}
							/>
						))}
					</div>
				</fieldset>
			)}
			{source !== "backup" && (
				<>
					<Row>
						<Field label={t("Processor threads")}>
							<NumberInput
								placeholder={t("Default")}
								value={cpu}
								onValue={setCpu}
							/>
						</Field>
						<Field label={t("Memory (GiB)")}>
							<NumberInput
								decimal
								placeholder={t("Default")}
								value={memory}
								onValue={setMemory}
							/>
						</Field>
						<Field label={t("Root disk (GiB)")}>
							<NumberInput
								decimal
								placeholder={t("Default")}
								value={size}
								onValue={setSize}
							/>
						</Field>
						<Choose
							label={t("Storage pool")}
							value={rootPool}
							onChange={setPool}
							options={[
								...(root
									? [{ value: "profile", label: t("From profile") }]
									: []),
								...(pools ?? []).map(({ name }) => ({
									value: name,
									label: name,
								})),
							]}
						/>
						{host && (
							<p className="col-span-full text-xs text-muted-foreground tabular-nums">
								{t("Server total: {value}", {
									value: `${t("{total} threads", { total: host.cpu })} · ${formatBytes(host.memory)}`,
								})}
							</p>
						)}
					</Row>
					<Choose
						label={t("Network")}
						value={network}
						onChange={setNetwork}
						options={[
							{ value: "profile", label: t("From profile") },
							...(networks ?? []).map(({ name }) => ({
								value: name,
								label: name,
							})),
						]}
					/>
				</>
			)}
			{source !== "backup" && (
				<Checkbox
					label={t("Start after creation")}
					checked={start}
					onChange={setStart}
				/>
			)}
			{source !== "backup" && (
				<Advanced>
					<Field label={t("Description")}>
						<Input
							value={description}
							onChange={(event) => setDescription(event.target.value)}
						/>
					</Field>
					{source !== "iso" && (
						<Field
							label={t("Cloud-init user data")}
							info={
								<Info about="cloud-init user data" page="cloud-init/">
									{t(
										"User data for cloud-init, applied on first start by images of the cloud variant.",
									)}
								</Info>
							}
						>
							<TextArea
								placeholder="#cloud-config"
								value={userData}
								onChange={(event) => setUserData(event.target.value)}
							/>
						</Field>
					)}
					{type === "virtual-machine" && (
						<div className="flex items-center gap-1.5">
							<Checkbox
								label={t("Secure boot")}
								checked={secureBoot}
								onChange={setSecureBoot}
							/>
							<Info about="secure boot" page="reference/instance_options/">
								{t(
									"Whether UEFI secure boot is enforced with the default Microsoft keys.",
								)}
							</Info>
						</div>
					)}
				</Advanced>
			)}
		</Form>
	);
}
