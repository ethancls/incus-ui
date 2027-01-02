// SPDX-FileCopyrightText: 2026 Contributors to Incus UI <https://github.com/lxc/incus-ui>
// SPDX-License-Identifier: Apache-2.0

/** The rest of a version 1 scriptlet, kept to the letter so that servers that run one are recognised. */
export const bodyV1 = `
PLAIN = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.-"

# What a member may do in a project, by kind of object. Anything else is refused.
MEMBER = {
    "project": [
        "can_view",
        "can_view_events",
        "can_view_operations",
        "can_create_image_aliases",
        "can_create_images",
        "can_create_instances",
        "can_create_network_acls",
        "can_create_network_address_sets",
        "can_create_network_zones",
        "can_create_networks",
        "can_create_profiles",
        "can_create_storage_buckets",
        "can_create_storage_volumes",
    ],
    "instance": [
        "can_view",
        "can_view_sensitive",
        "can_edit",
        "can_access_console",
        "can_access_files",
        "can_connect_nbd",
        "can_connect_sftp",
        "can_connect_tcp",
        "can_exec",
        "can_manage_backups",
        "can_manage_snapshots",
        "can_update_state",
    ],
    "profile": ["can_view", "can_view_sensitive", "can_edit"],
    "image": ["can_view", "can_edit"],
    "image_alias": ["can_view", "can_edit"],
    "network": ["can_view", "can_edit"],
    "network_acl": ["can_view", "can_edit"],
    "network_address_set": ["can_view", "can_edit"],
    "network_zone": ["can_view", "can_edit"],
    "storage_bucket": ["can_view", "can_edit", "can_manage_backups"],
    "storage_volume": [
        "can_view",
        "can_edit",
        "can_access_files",
        "can_connect_nbd",
        "can_connect_sftp",
        "can_manage_backups",
        "can_manage_snapshots",
    ],
}

# The pages of the API where a project reads what it shares with the default project.
SHARED = {
    "image": "/1.0/images",
    "network": "/1.0/network",
    "network_zone": "/1.0/network-zones",
    "profile": "/1.0/profiles",
    "storage_bucket": "/buckets",
    "storage_volume": "/volumes",
}

def groups_of(details):
    value = details.Claims.get(CLAIM)
    if type(value) == "string":
        value = [value]
    if type(value) != "list":
        return []
    return [group for group in value if type(group) == "string" and group]

def any_in(names, groups):
    for name in names:
        if name in groups:
            return True
    return False

def is_plain(project):
    for character in project.elems():
        if character not in PLAIN:
            return False
    return project != ""

def is_member(groups, project):
    if any_in(MEMBERS_OF.get(project, []), groups):
        return True
    if not STANDARD or not is_plain(project):
        return False
    name = project.lower()
    if name in ["admins", "viewers"] or name.endswith("-viewers"):
        return False
    return "incus-" + project in groups

def is_viewer(groups, project):
    if any_in(VIEWERS_OF.get(project, []), groups):
        return True
    return STANDARD and is_plain(project) and "incus-" + project + "-viewers" in groups

# Whether these groups open at least one project, by name.
def opens_project(groups):
    for names in MEMBERS_OF.values() + VIEWERS_OF.values():
        if any_in(names, groups):
            return True
    for group in groups:
        if not group.startswith("incus-"):
            continue
        project = group[len("incus-"):]
        if is_member([group], project):
            return True
        if project.endswith("-viewers") and is_viewer([group], project[:-len("-viewers")]):
            return True
    return False

def reads_shared(details, groups, kind):
    if details.IsAllProjectsRequest or details.ProjectName == "default":
        return False
    if not is_member(groups, details.ProjectName) and not is_viewer(groups, details.ProjectName):
        return False
    # Creating an instance checks the image and profiles it uses.
    if kind in ["image", "profile"] and details.Path.startswith("/1.0/instances"):
        return True
    return details.Method == "GET" and kind in SHARED and SHARED[kind] in details.Path

def authorize(details, object, entitlement):
    if details.Protocol != "oidc":
        return False
    groups = groups_of(details)
    if not groups:
        return False
    if any_in(ADMINS, groups):
        return True

    kind, _, path = object.partition(":")
    if any_in(VIEWERS, groups):
        if entitlement == "can_view":
            return True
        if kind == "server" and entitlement in ["can_view_resources", "can_view_metrics"]:
            return True

    if kind in ["server", "storage_pool"]:
        return entitlement == "can_view" and opens_project(groups)
    if kind not in MEMBER:
        return False

    project = path.split("/")[0]
    if is_member(groups, project):
        return entitlement in MEMBER[kind]
    if entitlement != "can_view":
        return False
    return is_viewer(groups, project) or (project == "default" and reads_shared(details, groups, kind))
`;
