// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { type ReactNode, useState } from "react";
import { useT } from "@/i18n";
import type { InstanceDetail } from "@/instance/api";
import { NbdConnection } from "@/instance/connections";
import { Glyph } from "@/layout/controls";
import { Bitmaps } from "./bitmaps.tsx";
import { MemoryDump } from "./memory-dump.tsx";
import { Metadata } from "./metadata.tsx";
import { Nvram } from "./nvram.tsx";
import { Repair } from "./repair.tsx";

/** Reads its content only once opened. */
function Section({ title, children }: { title: string; children: ReactNode }) {
	const [open, setOpen] = useState(false);
	return (
		<section className="border-b last:border-b-0">
			<h2>
				<button
					type="button"
					aria-expanded={open}
					onClick={() => setOpen(!open)}
					className="row flex h-12 w-full items-center gap-2 px-3 text-left text-sm"
				>
					<Glyph
						name="next"
						className={`text-muted-foreground transition-transform duration-150 ${open ? "rotate-90" : ""}`}
					/>
					{title}
				</button>
			</h2>
			{open && <div className="px-3 pt-1 pb-5">{children}</div>}
		</section>
	);
}

export function LowLevel({ instance }: { instance: InstanceDetail }) {
	const t = useT();
	const vm = instance.type === "virtual-machine";
	return (
		<div>
			<Section title={t("Image metadata and templates")}>
				<Metadata instance={instance} />
			</Section>
			{vm && (
				<>
					<Section title={t("UEFI variables")}>
						<Nvram instance={instance} />
					</Section>
					<Section title={t("Dirty bitmaps")}>
						<Bitmaps instance={instance} />
					</Section>
					<Section title={t("Memory dump")}>
						<MemoryDump instance={instance} />
					</Section>
					<Section title={t("NBD connection")}>
						<NbdConnection instance={instance} />
					</Section>
					<Section title={t("Repair")}>
						<Repair instance={instance} />
					</Section>
				</>
			)}
		</div>
	);
}
