import { translate } from "@/i18n";
// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

export const IMAGE_SERVER = "https://images.linuxcontainers.org";

export type InstanceType = "container" | "virtual-machine";

export interface RemoteImage {
	alias: string;
	aliases: string[];
	os: string;
	release: string;
	variant: string;
	types: InstanceType[];
}

interface Product {
	aliases: string;
	arch: string;
	os: string;
	release_title: string;
	variant: string;
	versions: Record<string, { items: Record<string, unknown> }>;
}

const architectures: Record<string, string> = {
	x86_64: "amd64",
	aarch64: "arm64",
	armv7l: "armhf",
	i686: "i386",
	ppc64le: "ppc64el",
};

let index: Promise<Record<string, Product>> | undefined;

function readIndex() {
	index ??= fetch(`${IMAGE_SERVER}/streams/v1/images.json`)
		.then(async (response) => {
			if (!response.ok)
				throw new Error(
					translate("{IMAGE_SERVER} answered {status}.", {
						IMAGE_SERVER: IMAGE_SERVER,
						status: response.status,
					}),
				);
			return (await response.json()).products as Record<string, Product>;
		})
		.catch((cause) => {
			index = undefined;
			throw cause;
		});
	return index;
}

/** The public images that run on the server's architecture. */
export async function readRemoteImages(
	architecture: string,
): Promise<RemoteImage[]> {
	const arch = architectures[architecture] ?? architecture;
	return Object.values(await readIndex())
		.filter((product) => product.arch === arch)
		.map((product) => {
			const latest = Object.keys(product.versions).sort().at(-1) ?? "";
			const items = Object.keys(product.versions[latest]?.items ?? {});
			const types: InstanceType[] = [];
			if (items.some((name) => name.startsWith("root.")))
				types.push("container");
			if (items.includes("disk.qcow2")) types.push("virtual-machine");
			const aliases = product.aliases.split(",");
			return {
				alias: aliases[0],
				aliases,
				os: product.os,
				release: product.release_title,
				variant: product.variant,
				types,
			};
		})
		.sort((a, b) =>
			a.alias.localeCompare(b.alias, undefined, { numeric: true }),
		);
}
