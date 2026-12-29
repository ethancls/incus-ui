// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

import { useState } from "react";
import { Dialog } from "@/layout/controls";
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
	// Kept while the window fades out.
	const [shown, setShown] = useState(request);
	if (request && request !== shown) setShown(request);
	if (!shown) return null;
	return (
		<Dialog
			open={!!request}
			title={`New ${kinds.find(({ kind }) => kind === shown.kind)?.noun}`}
			size={
				shown.kind === "instance"
					? "large"
					: ["image", "network", "profile"].includes(shown.kind)
						? "medium"
						: "small"
			}
			keepOnOutsidePress
			onClose={closeCreate}
		>
			<CreateForm key={shown.kind} {...shown} />
		</Dialog>
	);
}
