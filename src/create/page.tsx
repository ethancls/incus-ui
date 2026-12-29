// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { PageHeader } from "@/layout/page-header";
import { BucketForm } from "./bucket.tsx";
import { ImageForm } from "./image.tsx";
import { InstanceForm } from "./instance.tsx";
import { IsoForm } from "./iso.tsx";
import { kinds } from "./kinds.ts";
import { NetworkForm } from "./network.tsx";
import { PoolForm } from "./pool.tsx";
import { ProfileForm } from "./profile.tsx";
import { ProjectForm } from "./project.tsx";
import {
	type CreateKind,
	CreatePresetProvider,
	kindSlug,
	setCreateCancel,
} from "./store.ts";
import { VolumeForm } from "./volume.tsx";

/** The list page of each kind, for Cancel when history cannot go back. */
const home: Record<CreateKind, string> = {
	instance: "/instances",
	image: "/images",
	profile: "/profiles",
	network: "/networks",
	pool: "/storage-pools",
	volume: "/storage/volumes",
	bucket: "/storage/buckets",
	iso: "/storage/isos",
	project: "/projects",
};

function CreateForm({
	kind,
	initialType,
}: {
	kind: CreateKind;
	initialType?: "container" | "virtual-machine";
}) {
	switch (kind) {
		case "instance":
			return <InstanceForm initialType={initialType} />;
		case "image":
			return <ImageForm />;
		case "profile":
			return <ProfileForm />;
		case "network":
			return <NetworkForm />;
		case "pool":
			return <PoolForm />;
		case "volume":
			return <VolumeForm />;
		case "bucket":
			return <BucketForm />;
		case "iso":
			return <IsoForm />;
		case "project":
			return <ProjectForm />;
	}
}

export function CreatePage({
	kind,
	presets,
}: {
	kind: CreateKind;
	presets: {
		type?: "container" | "virtual-machine";
		pool?: string;
		project?: string;
	};
}) {
	const frame = useRef<HTMLDivElement>(null);
	const router = useRouter();
	const navigate = useNavigate();
	const goBack = () => {
		// Anything typed stays for the next attempt when possible.
		const state = router.history.location.state as { __TSR_index?: number };
		if ((state?.__TSR_index ?? 0) > 0) router.history.back();
		else void navigate({ to: home[kind] });
	};
	useEffect(() => {
		setCreateCancel(goBack);
		return () => setCreateCancel(undefined);
	});
	useEffect(() => {
		const listen = (event: KeyboardEvent) => {
			// Escape closes an open list or window before leaving the page.
			if (event.key !== "Escape" || event.defaultPrevented) return;
			if (
				document.querySelector(
					'[role="listbox"], [role="menu"], [role="dialog"]',
				)
			)
				return;
			goBack();
		};
		window.addEventListener("keydown", listen);
		return () => window.removeEventListener("keydown", listen);
	});
	useEffect(() => {
		frame.current
			?.querySelector<HTMLElement>(
				`[data-kind-form="${kind}"] :is(input:not([type="radio"]):not([type="checkbox"]):not([type="file"]), textarea)`,
			)
			?.focus();
	}, [kind]);
	const active = kinds.find(({ kind: item }) => item === kind) ?? kinds[0];
	return (
		<>
			<PageHeader title={active.label} parent={{ title: "New", to: "/new" }} />
			<div className="grid gap-6 md:grid-cols-[13rem_minmax(0,1fr)]">
				<nav
					aria-label="New"
					className="-mx-3 flex gap-1 overflow-x-auto px-3 md:mx-0 md:flex-col md:overflow-visible md:px-0"
				>
					{kinds.map(({ kind: item, label, icon: Icon }) => (
						<Link
							key={item}
							to="/new/$kind"
							params={{ kind: kindSlug[item] }}
							aria-current={item === kind ? "page" : undefined}
							className="row flex h-9 shrink-0 items-center gap-2.5 px-2.5 text-muted-foreground hover:text-foreground aria-current:bg-primary/10 aria-current:text-primary"
						>
							<Icon className="size-4" />
							<span className="whitespace-nowrap">{label}</span>
						</Link>
					))}
				</nav>
				<div ref={frame} className="min-w-0">
					<CreatePresetProvider presets={presets}>
						{kinds.map(({ kind: item }) => (
							<div key={item} data-kind-form={item} hidden={item !== kind}>
								<CreateForm kind={item} initialType={presets.type} />
							</div>
						))}
					</CreatePresetProvider>
				</div>
			</div>
		</>
	);
}
