// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
import { TargetSelect } from "@/cluster/location";
import { Checkbox, Info } from "@/layout/controls";
import { formatBytes } from "@/monitoring/format";
import { type Image, readIsos, type Volume } from "../resources/api.ts";
import { create, path, useList } from "./api.ts";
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
	Form,
	Input,
	Label,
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

type Source = "remote" | "local" | "iso";

function useIsos(project: string) {
	const [isos, setIsos] = useState<Volume[]>();
	useEffect(() => {
		const abort = new AbortController();
		setIsos(undefined);
		readIsos({ project }, abort.signal).then(
			(found) => !abort.signal.aborted && setIsos(found),
			() => !abort.signal.aborted && setIsos([]),
		);
		return () => abort.abort();
	}, [project]);
	return isos;
}

export function InstanceForm({ initialType }: { initialType?: InstanceType }) {
	const lead = useLead();
	const { project, field: projectField } = useProject();
	const [name, setName] = useState("");
	const [target, setTarget] = useState("");
	const [type, setType] = useState<InstanceType>(initialType ?? "container");
	const [source, setSource] = useState<Source>("remote");
	const [image, setImage] = useState("");
	const [iso, setIso] = useState("");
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

	const environment = useEnvironment();
	const remote = useRemoteImages(environment?.architectures?.[0]);
	const local = useList<Image>(path(["images"], { recursion: "1", project }));
	const isos = useIsos(project);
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

	const changeType = (next: InstanceType) => {
		setType(next);
		setImage("");
		if (next === "container" && source === "iso") setSource("remote");
	};
	useEffect(() => {
		if (!initialType) return;
		setType(initialType);
		setImage("");
		if (initialType === "container")
			setSource((current) => (current === "iso" ? "remote" : current));
	}, [initialType]);

	const picked = options?.find((item) => item.id === image);
	const summary: [string, string | undefined][] = [
		["Name", name],
		["Type", type === "container" ? "Container" : "Virtual machine"],
		[
			"Image",
			source === "iso"
				? iso.split("/")[1]
				: picked && [picked.name, picked.note].filter(Boolean).join(" "),
		],
		["Processor threads", cpu || "Default"],
		["Memory", memory ? `${memory} GiB` : "Default"],
		[
			"Root disk",
			[size && `${size} GiB`, poolName].filter(Boolean).join(" on ") ||
				"Default",
		],
		[
			"Network",
			(network && network !== "profile" ? network : nic?.[1].network) ||
				nic?.[1].parent ||
				"None",
		],
		["Project", project],
	];

	return (
		<Form
			aside={
				<dl className="space-y-2">
					{summary.map(([label, value]) => (
						<div key={label} className="flex justify-between gap-3">
							<dt className="text-muted-foreground">{label}</dt>
							<dd className="min-w-0 truncate text-right">{value || "None"}</dd>
						</div>
					))}
				</dl>
			}
			submit={async (report) => {
				if (source !== "iso" && !options?.some((item) => item.id === image))
					throw new Error("Choose an image.");
				const volume = isos?.find(
					(item) => `${item.pool}/${item.name}` === iso,
				);
				if (source === "iso" && !volume) throw new Error("Choose an ISO.");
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
			<Field label="Name">
				<Input
					required
					pattern={NAME}
					data-hint={NAME_HINT}
					maxLength={63}
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field>
			<div>
				<Label
					info={
						<Info about="instance types" page="explanation/instances/">
							<p>
								<strong>Container</strong>
								Shares the host kernel. Light, starts in a second, and runs
								programs directly.
							</p>
							<p>
								<strong>Virtual machine</strong>
								Runs its own kernel inside an emulated computer. Heavier, and
								boots like a real machine.
							</p>
						</Info>
					}
				>
					Type
				</Label>
				<Choices
					label="Type"
					value={type}
					onChange={changeType}
					options={[
						{ key: "container", label: "Container" },
						{ key: "virtual-machine", label: "Virtual machine" },
					]}
				/>
			</div>
			<div className="space-y-2">
				<Choices
					label="Source"
					value={source}
					onChange={(next) => {
						setSource(next);
						setImage("");
					}}
					options={[
						{ key: "remote", label: "Public images" },
						{ key: "local", label: "Local images" },
						...(type === "virtual-machine"
							? [{ key: "iso" as const, label: "ISO" }]
							: []),
					]}
				/>
				{source === "iso" ? (
					<Choose
						label="Installation disc"
						placeholder={
							isos?.length === 0 ? "No ISO in this project" : "Select"
						}
						value={iso}
						onChange={setIso}
						options={isos?.map((volume) => ({
							value: `${volume.pool}/${volume.name}`,
							label: volume.name,
							detail: volume.pool,
						}))}
					/>
				) : (
					<ImagePicker
						options={options}
						error={source === "remote" ? remote.error : local.error}
						value={image}
						onChange={setImage}
					/>
				)}
			</div>
			{projectField}
			<TargetSelect value={target} onChange={setTarget} />
			<fieldset>
				<legend className="sr-only">Profiles</legend>
				<Label
					info={
						<Info about="profiles" page="profiles/">
							A profile is a set of options and devices applied to instances, in
							order.
						</Info>
					}
				>
					Profiles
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
			<Row>
				<Field label="Processor threads">
					<NumberInput placeholder="Default" value={cpu} onValue={setCpu} />
				</Field>
				<Field label="Memory (GiB)">
					<NumberInput
						decimal
						placeholder="Default"
						value={memory}
						onValue={setMemory}
					/>
				</Field>
				<Field label="Root disk (GiB)">
					<NumberInput
						decimal
						placeholder="Default"
						value={size}
						onValue={setSize}
					/>
				</Field>
				<Choose
					label="Storage pool"
					value={rootPool}
					onChange={setPool}
					options={[
						...(root ? [{ value: "profile", label: "From profile" }] : []),
						...(pools ?? []).map(({ name }) => ({ value: name, label: name })),
					]}
				/>
			</Row>
			<Choose
				label="Network"
				value={network}
				onChange={setNetwork}
				options={[
					{ value: "profile", label: "From profile" },
					...(networks ?? []).map(({ name }) => ({ value: name, label: name })),
				]}
			/>
			<Checkbox
				label="Start after creation"
				checked={start}
				onChange={setStart}
			/>
			<Advanced>
				<Field label="Description">
					<Input
						value={description}
						onChange={(event) => setDescription(event.target.value)}
					/>
				</Field>
				{source !== "iso" && (
					<Field
						label="Cloud-init user data"
						info={
							<Info about="cloud-init user data" page="cloud-init/">
								User data for cloud-init, applied on first start by images of
								the cloud variant.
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
							label="Secure boot"
							checked={secureBoot}
							onChange={setSecureBoot}
						/>
						<Info about="secure boot" page="reference/instance_options/">
							Whether UEFI secure boot is enforced with the default Microsoft
							keys.
						</Info>
					</div>
				)}
			</Advanced>
		</Form>
	);
}
