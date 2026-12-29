// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { useT } from "@/i18n";
import { type InstanceDetail, instancePath } from "@/instance/api";
import { Select } from "@/layout/controls";
import { DownloadIcon } from "@/layout/icons";

const formats = [
	{ value: "elf", label: "ELF", extension: "elf" },
	{ value: "kdump-zlib", label: "kdump, zlib", extension: "kdump" },
	{
		value: "kdump-raw-zlib",
		label: "kdump, raw zlib",
		extension: "kdump",
	},
	{ value: "win-dmp", label: "Windows dump", extension: "dmp" },
];

/** A plain link, so the browser writes the dump to disk as it arrives. */
export function MemoryDump({ instance }: { instance: InstanceDetail }) {
	const t = useT();
	const [format, setFormat] = useState("elf");
	const extension = formats.find((item) => item.value === format)?.extension;
	if (instance.status !== "Running")
		return (
			<p className="text-sm text-muted-foreground">
				{t("Start the instance to dump its memory.")}
			</p>
		);
	return (
		<div className="flex flex-wrap items-center gap-2">
			<Select
				label={t("Format")}
				value={format}
				onChange={setFormat}
				options={formats}
				className="w-48!"
			/>
			<a
				className="control"
				href={instancePath(instance, `/debug/memory?format=${format}`)}
				download={`${instance.name}-memory.${extension}`}
			>
				<DownloadIcon className="size-4" />
				{t("Download")}
			</a>
		</div>
	);
}
