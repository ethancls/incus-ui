// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	createContext,
	createElement,
	type ReactNode,
	useContext,
	useEffect,
	useRef,
} from "react";
import type { Action } from "@/auth/rights";
import { getRouter } from "@/router";

export type CreateKind =
	| "instance"
	| "image"
	| "profile"
	| "network"
	| "acl"
	| "address-set"
	| "zone"
	| "integration"
	| "pool"
	| "volume"
	| "bucket"
	| "iso"
	| "project";

export type InstanceSource = "remote" | "local" | "iso" | "backup";

export interface CreateRequest {
	kind: CreateKind;
	type?: "container" | "virtual-machine";
	source?: InstanceSource;
	pool?: string;
	project?: string;
}

export interface CreatePresets {
	type?: "container" | "virtual-machine";
	source?: InstanceSource;
	/** Back to the instance form once an ISO is added. */
	from?: "instance";
	iso?: string;
	pool?: string;
	project?: string;
}

/** The route path of each kind on /new. */
export const kindSlug: Record<CreateKind, string> = {
	instance: "instance",
	image: "image",
	profile: "profile",
	network: "network",
	acl: "acl",
	"address-set": "address-set",
	zone: "zone",
	integration: "integration",
	pool: "storage-pool",
	volume: "volume",
	bucket: "bucket",
	iso: "iso",
	project: "project",
};

export const kindOf = (slug: string): CreateKind | undefined =>
	Object.entries(kindSlug).find(([, value]) => value === slug)?.[0] as
		| CreateKind
		| undefined;

/** What creating one kind asks of Incus; an ISO is a volume. */
export const createAction = (kind: CreateKind): Action =>
	`${kind === "iso" ? "volume" : kind}.create`;

/** Takes the person to the creation page for one kind. */
export function openCreate(request: CreateRequest): void {
	void getRouter().navigate({
		to: "/new/$kind",
		params: { kind: kindSlug[request.kind] },
		search: {
			type: request.type,
			source: request.source,
			pool: request.pool,
			project: request.project,
		},
	});
}

/** Where Cancel and Escape lead; the creation page sets it while mounted. */
let onCancelCreate: (() => void) | undefined;

export const setCreateCancel = (action: (() => void) | undefined) => {
	onCancelCreate = action;
};

export const cancelCreate = () => onCancelCreate?.();

/** Values carried in the URL, such as /new/volume?pool=default. */
const PresetContext = createContext<CreatePresets | undefined>(undefined);

export const useCreatePresets = () => useContext(PresetContext);

export function CreatePresetProvider({
	presets,
	children,
}: {
	presets: CreatePresets;
	children: ReactNode;
}) {
	return createElement(PresetContext, { value: presets }, children);
}

/** What the form around a field creates. */
export const CreateKindContext = createContext<CreateKind>("instance");

const MarkCleanContext = createContext<() => void>(() => {});

/** Clears the unsaved state once a form has been sent. */
export const useMarkClean = () => useContext(MarkCleanContext);

export function MarkCleanProvider({
	onClean,
	children,
}: {
	onClean(): void;
	children: ReactNode;
}) {
	return createElement(MarkCleanContext, { value: onClean }, children);
}

const created = new Set<() => void>();

/** Tells mounted lists that Incus has something new. */
export function announceCreated() {
	for (const listener of created) listener();
}

export function useOnCreated(action: (() => void) | undefined) {
	const latest = useRef(action);
	useEffect(() => {
		latest.current = action;
	});
	useEffect(() => {
		const listener = () => latest.current?.();
		created.add(listener);
		return () => {
			created.delete(listener);
		};
	}, []);
}
