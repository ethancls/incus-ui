// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
} from "@hyecompany/vem-ui";
import { useState } from "react";
import { BucketForm } from "./bucket.tsx";
import { ImageForm } from "./image.tsx";
import { InstanceForm } from "./instance.tsx";
import { IsoForm } from "./iso.tsx";
import { kinds } from "./kinds.ts";
import { NetworkForm } from "./network.tsx";
import { PoolForm } from "./pool.tsx";
import { ProfileForm } from "./profile.tsx";
import { ProjectForm } from "./project.tsx";
import { type CreateRequest, closeCreate, useCreateRequest } from "./store.ts";
import { VolumeForm } from "./volume.tsx";

function CreateForm({ kind, type }: CreateRequest) {
	switch (kind) {
		case "instance":
			return <InstanceForm initialType={type} />;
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

export function CreatePanel() {
	const request = useCreateRequest();
	// Kept while the panel slides out.
	const [shown, setShown] = useState(request);
	if (request && request !== shown) setShown(request);
	return (
		<Sheet
			open={!!request}
			onOpenChange={(open, details) => {
				// A stray click must not lose what was typed or stop an upload.
				if (!open && details.reason !== "outside-press") closeCreate();
			}}
		>
			<SheetContent
				side="right"
				className="data-[side=right]:w-full data-[side=right]:sm:max-w-md"
			>
				{shown && (
					<>
						<SheetHeader>
							<SheetTitle>
								New {kinds.find(({ kind }) => kind === shown.kind)?.noun}
							</SheetTitle>
						</SheetHeader>
						<CreateForm key={shown.kind} {...shown} />
					</>
				)}
			</SheetContent>
		</Sheet>
	);
}
