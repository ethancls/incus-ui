// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useEffect, useState } from "react";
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
	Check,
	Field,
	Form,
	Input,
	Row,
	Select,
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
	const [type, setType] = useState<InstanceType>(initialType ?? "container");
	const [source, setSource] = useState<Source>("remote");
	const [image, setImage] = useState("");
	const [iso, setIso] = useState("");
	const [chosen, setChosen] = useState<string[]>(["default"]);
	const [cpu, setCpu] = useState("");
	const [memory, setMemory] = useState("");
	const [size, setSize] = useState("");
	const [pool, setPool] = useState("");
	const [network, setNetwork] = useState("");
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
	const rootPool = pool || (root ? "" : (pools?.[0]?.name ?? ""));

	const changeType = (next: InstanceType) => {
		setType(next);
		setImage("");
		if (next === "container" && source === "iso") setSource("remote");
	};

	return (
		<Form
			submit={async (report) => {
				if (source !== "iso" && !options?.some((item) => item.id === image))
					throw new Error("Choose an image.");
				const volume = isos?.find(
					(item) => `${item.pool}/${item.name}` === iso,
				);
				if (source === "iso" && !volume) throw new Error("Choose an ISO.");
				const devices: Record<string, Record<string, string>> = {};
				if (size || rootPool)
					devices[root?.[0] ?? "root"] = compact({
						...root?.[1],
						type: "disk",
						path: "/",
						pool: rootPool || root?.[1].pool,
						size: gibibytes(size) ?? root?.[1].size,
					});
				if (network) {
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
					path(["instances"], { project }),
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
					autoFocus
					required
					pattern={NAME}
					title={NAME_HINT}
					maxLength={63}
					value={name}
					onChange={(event) => setName(event.target.value)}
				/>
			</Field>
			<Choices
				label="Type"
				value={type}
				onChange={changeType}
				options={[
					{ key: "container", label: "Container" },
					{ key: "virtual-machine", label: "Virtual machine" },
				]}
			/>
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
					<Field label="Installation disc">
						<Select
							required
							value={iso}
							onChange={(event) => setIso(event.target.value)}
						>
							<option value="">
								{isos?.length === 0 ? "No ISO in this project" : "Choose"}
							</option>
							{isos?.map((volume) => (
								<option
									key={`${volume.pool}/${volume.name}`}
									value={`${volume.pool}/${volume.name}`}
								>
									{volume.name} ({volume.pool})
								</option>
							))}
						</Select>
					</Field>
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
			<fieldset>
				<legend className="mb-1 text-[13px] text-muted-foreground">
					Profiles
				</legend>
				<div className="flex flex-wrap gap-x-4">
					{profiles?.map((item) => (
						<Check
							key={item.name}
							label={item.name}
							checked={chosen.includes(item.name)}
							onChange={(event) =>
								setChosen((current) =>
									event.target.checked
										? [...current, item.name]
										: current.filter((other) => other !== item.name),
								)
							}
						/>
					))}
				</div>
			</fieldset>
			<Row>
				<Field label="CPUs">
					<Input
						type="number"
						min={1}
						step={1}
						placeholder="Default"
						value={cpu}
						onChange={(event) => setCpu(event.target.value)}
					/>
				</Field>
				<Field label="Memory (GiB)">
					<Input
						type="number"
						min={0.125}
						step="any"
						placeholder="Default"
						value={memory}
						onChange={(event) => setMemory(event.target.value)}
					/>
				</Field>
				<Field label="Root disk (GiB)">
					<Input
						type="number"
						min={1}
						step="any"
						placeholder="Default"
						value={size}
						onChange={(event) => setSize(event.target.value)}
					/>
				</Field>
				<Field label="Storage pool">
					<Select value={rootPool} onChange={(e) => setPool(e.target.value)}>
						{root && <option value="">From profile</option>}
						{pools?.map((item) => (
							<option key={item.name}>{item.name}</option>
						))}
					</Select>
				</Field>
			</Row>
			<Field label="Network">
				<Select value={network} onChange={(e) => setNetwork(e.target.value)}>
					<option value="">From profile</option>
					{networks?.map((item) => (
						<option key={item.name}>{item.name}</option>
					))}
				</Select>
			</Field>
			<Check
				label="Start after creation"
				checked={start}
				onChange={(event) => setStart(event.target.checked)}
			/>
			<Advanced>
				<Field label="Description">
					<Input
						value={description}
						onChange={(event) => setDescription(event.target.value)}
					/>
				</Field>
				{source !== "iso" && (
					<Field label="Cloud-init user data">
						<TextArea
							placeholder="#cloud-config"
							value={userData}
							onChange={(event) => setUserData(event.target.value)}
						/>
					</Field>
				)}
				{type === "virtual-machine" && (
					<Check
						label="Secure boot"
						checked={secureBoot}
						onChange={(event) => setSecureBoot(event.target.checked)}
					/>
				)}
			</Advanced>
		</Form>
	);
}
