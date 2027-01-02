// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useCan } from "@/auth/rights";
import { useT } from "@/i18n";
import { origin } from "@/layout/origin";
import { PageHeader } from "@/layout/page-header";
import { PAGES } from "@/layout/search-api";
import { UnsavedGuard } from "@/layout/unsaved";
import { AclForm } from "./acl.tsx";
import { AddressSetForm } from "./address-set.tsx";
import { BucketForm } from "./bucket.tsx";
import { ImageForm } from "./image.tsx";
import { InstanceForm } from "./instance.tsx";
import { IntegrationForm } from "./integration.tsx";
import { IsoForm } from "./iso.tsx";
import { kinds as everyKind } from "./kinds.ts";
import { NetworkForm } from "./network.tsx";
import { PoolForm } from "./pool.tsx";
import { ProfileForm } from "./profile.tsx";
import { ProjectForm } from "./project.tsx";
import {
	type CreateKind,
	CreateKindContext,
	CreatePresetProvider,
	type CreatePresets,
	createAction,
	kindSlug,
	SendingProvider,
	setCreateCancel,
} from "./store.ts";
import { VolumeForm } from "./volume.tsx";
import { ZoneForm } from "./zone.tsx";

/** The list page of each kind, for Cancel when history cannot go back. */
const home: Record<CreateKind, string> = {
	instance: "/instances",
	image: "/images",
	profile: "/profiles",
	network: "/networks",
	acl: "/networks/acls",
	"address-set": "/networks/address-sets",
	zone: "/networks/zones",
	integration: "/networks/integrations",
	pool: "/storage-pools",
	volume: "/storage/volumes",
	bucket: "/storage/buckets",
	iso: "/storage/isos",
	project: "/projects",
};

/** The same families as the main navigation. */
const groups: { label: string; kinds: CreateKind[] }[] = [
	{ label: "Compute", kinds: ["instance", "image", "profile"] },
	{
		label: "Resources",
		kinds: [
			"network",
			"acl",
			"address-set",
			"zone",
			"integration",
			"pool",
			"volume",
			"bucket",
			"iso",
		],
	},
	{ label: "Administration", kinds: ["project"] },
];

/** Every field of one form, so a change and its undo compare equal. */
function serialize(root: HTMLElement): string {
	const parts: string[] = [];
	for (const field of root.querySelectorAll<
		HTMLInputElement | HTMLTextAreaElement
	>("input, textarea")) {
		if (!(field instanceof HTMLInputElement)) {
			const name =
				field.getAttribute("aria-labelledby") ??
				field.getAttribute("aria-label");
			parts.push(`${name ?? ""}=${field.value}`);
			continue;
		}
		if (field.type === "radio") {
			if (field.checked) parts.push(`radio:${field.name}:${field.value}`);
			continue;
		}
		if (field.type === "checkbox") {
			parts.push(
				`check:${field.name || field.getAttribute("aria-label")}:${field.checked}`,
			);
			continue;
		}
		if (field.type === "file") {
			parts.push(`file:${field.files?.[0]?.name ?? ""}`);
			continue;
		}
		const name =
			field.getAttribute("aria-labelledby") ?? field.getAttribute("aria-label");
		parts.push(`${name ?? ""}=${field.value}`);
	}
	for (const box of root.querySelectorAll('[role="checkbox"]')) {
		parts.push(
			`box:${box.getAttribute("aria-label") ?? box.textContent}:${box.getAttribute("aria-checked")}`,
		);
	}
	for (const select of root.querySelectorAll("button.control[aria-label]")) {
		parts.push(
			`choose:${select.getAttribute("aria-label")}=${select.textContent}`,
		);
	}
	return parts.join("|");
}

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
		case "acl":
			return <AclForm />;
		case "address-set":
			return <AddressSetForm />;
		case "zone":
			return <ZoneForm />;
		case "integration":
			return <IntegrationForm />;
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
	presets: CreatePresets;
}) {
	const t = useT();
	const can = useCan();
	const kinds = everyKind.filter((item) => can(createAction(item.kind)));
	const frame = useRef<HTMLDivElement>(null);
	const menu = useRef<HTMLElement>(null);
	// On a phone the menu is one row, which must show the current kind.
	useEffect(() => {
		const row = menu.current;
		const item = row?.querySelector<HTMLElement>(`[data-kind="${kind}"]`);
		row?.closest(".view-body")?.scrollTo(0, 0);
		if (row && item)
			row.scrollLeft +=
				item.getBoundingClientRect().left -
				row.getBoundingClientRect().left -
				(row.clientWidth - item.offsetWidth) / 2;
	}, [kind]);
	const router = useRouter();
	const navigate = useNavigate();
	const [dirty, setDirty] = useState(false);
	const dirtyRef = useRef(false);
	const baselines = useRef<Partial<Record<CreateKind, string>>>({});
	// A discarded form goes back to its first values the next time it is shown.
	const [discarded, setDiscarded] = useState<ReadonlySet<CreateKind>>(
		new Set(),
	);
	const seen = useRef<{
		kind: CreateKind;
		form?: HTMLElement | null;
	}>({ kind });

	const markDirty = useCallback((next: boolean) => {
		if (dirtyRef.current === next) return;
		dirtyRef.current = next;
		setDirty(next);
	}, []);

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

	// Watches the form on screen: a change against its first values is unsaved.
	useEffect(() => {
		const root = frame.current;
		if (!root) return;
		const form = (target: CreateKind) =>
			root.querySelector<HTMLElement>(`[data-kind-form="${target}"]`);
		let pending = 0;
		let touched = false;
		let fresh = false;
		const check = (target: CreateKind) => {
			window.cancelAnimationFrame(pending);
			pending = requestAnimationFrame(() => {
				touched = false;
				const element = form(target);
				if (!element || seen.current.kind !== target) return;
				const now = serialize(element);
				const base = baselines.current[target];
				if (base === undefined) baselines.current[target] = now;
				else if (now !== base) markDirty(true);
				else if (dirtyRef.current) markDirty(false);
			});
		};
		const touch = () => {
			touched = true;
			check(seen.current.kind);
		};
		const onField = (event: Event) => {
			if ((event.target as HTMLElement).closest?.("[data-kind-form]")) touch();
		};
		const onChoice = (event: Event) => {
			const target = event.target as HTMLElement;
			if (
				target.closest?.('[role="checkbox"]') &&
				target.closest("[data-kind-form]")
			)
				touch();
			if (target.closest?.('[role="option"]')) {
				const current = form(seen.current.kind);
				if (current) touch();
			}
		};
		root.addEventListener("input", onField, true);
		root.addEventListener("change", onField, true);
		root.addEventListener("click", onChoice, true);
		document.addEventListener("click", onChoice, true);
		// Values that arrive from the server shape the first state, not a change.
		const observer = new MutationObserver(() => {
			if (touched || dirtyRef.current) return;
			const target = seen.current.kind;
			const element = form(target);
			if (element && !fresh) {
				fresh = true;
				requestAnimationFrame(() => {
					fresh = false;
					if (!touched && !dirtyRef.current) {
						const now = serialize(element);
						if (baselines.current[target] !== undefined)
							baselines.current[target] = now;
					}
				});
			}
		});
		observer.observe(root, {
			subtree: true,
			childList: true,
			characterData: true,
			attributes: true,
		});
		// A change of kind keeps what was typed; a discarded one starts over.
		const previous = form(seen.current.kind);
		if (previous && previous !== seen.current.form) {
			seen.current.form = previous;
			if (baselines.current[seen.current.kind] === undefined)
				baselines.current[seen.current.kind] = serialize(previous);
		}
		return () => {
			root.removeEventListener("input", onField, true);
			root.removeEventListener("change", onField, true);
			root.removeEventListener("click", onChoice, true);
			document.removeEventListener("click", onChoice, true);
			observer.disconnect();
			window.cancelAnimationFrame(pending);
		};
	}, [markDirty]);

	useEffect(() => {
		const left = seen.current.kind;
		if (left === kind) return;
		if (dirtyRef.current) {
			delete baselines.current[left];
			setDiscarded((current) => new Set(current).add(left));
		}
		seen.current.kind = kind;
		setDiscarded((current) => {
			if (!current.has(kind)) return current;
			const next = new Set(current);
			next.delete(kind);
			return next;
		});
		const element = frame.current?.querySelector<HTMLElement>(
			`[data-kind-form="${kind}"]`,
		);
		if (element) {
			if (baselines.current[kind] === undefined)
				baselines.current[kind] = serialize(element);
			markDirty(serialize(element) !== baselines.current[kind]);
		} else {
			markDirty(false);
		}
	}, [kind, markDirty]);

	const before = useRef<string>(undefined);
	const markSending = useCallback(
		(sending: boolean) => {
			const element = frame.current?.querySelector<HTMLElement>(
				`[data-kind-form="${kind}"]`,
			);
			if (!element) return;
			const now = serialize(element);
			if (sending) before.current = baselines.current[kind];
			baselines.current[kind] = sending ? now : before.current;
			markDirty(!sending && now !== before.current);
		},
		[kind, markDirty],
	);

	const from = origin() ?? {
		title: PAGES.find(({ to }) => to === home[kind])?.name ?? "Overview",
		to: home[kind],
	};
	const active =
		everyKind.find(({ kind: item }) => item === kind) ?? everyKind[0];
	return (
		<>
			<PageHeader title={active.label} parent={from} />
			<UnsavedGuard
				dirty={dirty}
				description={t("What you typed has not been created yet.")}
			/>
			<div className="create-page">
				<div className="create-zones">
					<nav
						aria-label={t("New")}
						ref={menu}
						className="scroll-fade side-nav"
					>
						{groups
							.map(({ label, kinds: members }) => ({
								label,
								members: kinds.filter((item) => members.includes(item.kind)),
							}))
							.filter(({ members }) => members.length)
							.map(({ label: group, members }) => (
								<Fragment key={group}>
									<span className="side-nav-label">{t(group)}</span>
									{members.map(({ kind: item, label, icon: Icon }) => (
										<Link
											key={item}
											to="/new/$kind"
											// One step back always leaves the form, whatever was looked at in it.
											replace
											params={{ kind: kindSlug[item] }}
											aria-current={item === kind ? "page" : undefined}
											data-kind={item}
											className="side-nav-item"
										>
											<Icon />
											{t(label)}
										</Link>
									))}
								</Fragment>
							))}
					</nav>
					<div ref={frame} className="min-w-0">
						<CreatePresetProvider presets={presets}>
							<SendingProvider value={markSending}>
								{kinds.map(({ kind: item }) =>
									discarded.has(item) && item !== kind ? null : (
										<div
											key={item}
											data-kind-form={item}
											hidden={item !== kind}
										>
											<CreateKindContext value={item}>
												<CreateForm kind={item} initialType={presets.type} />
											</CreateKindContext>
										</div>
									),
								)}
							</SendingProvider>
						</CreatePresetProvider>
					</div>
				</div>
			</div>
		</>
	);
}
