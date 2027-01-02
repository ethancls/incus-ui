// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

/** Stands for the client the build provides; a test that needs one mocks it. */
export const client = {
	subscribe: () => () => {},
	connectionSnapshot: () => ({ phase: "ready" }),
	upgrade: async () => ({ ready: false }),
};
