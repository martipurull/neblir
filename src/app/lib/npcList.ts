import {
  foldSharedName,
  spellingThatSortsFirst,
} from "@/app/lib/sharedNameFold";

export const UNGROUPED_NPC_HEADING = "Ungrouped";
const ARCHIVED_NPC_GROUP = "Archived";
/** Menu value for creating a group. Not a stored name. */
export const NEW_NPC_GROUP_MENU_VALUE = "\u241fnew";

export type NpcListEntry = {
  id: string;
  name: string;
  npcGroup?: string | null;
  hasPlayGrant: boolean;
};

export type NpcListSection<T extends NpcListEntry = NpcListEntry> = {
  heading: string;
  entries: T[];
};

const ungroupedKey = foldSharedName(UNGROUPED_NPC_HEADING);
const archivedKey = foldSharedName(ARCHIVED_NPC_GROUP);

/** Fold key for an NPC group. Blank, and anything that folds to Ungrouped, are Ungrouped. */
function npcGroupFoldKey(name: string | null | undefined): string {
  const trimmed = name?.trim() ?? "";
  if (trimmed === "") return "";
  const key = foldSharedName(trimmed);
  if (key === "" || key === ungroupedKey) return "";
  return key;
}

type NpcGroupSectionKind =
  | { kind: "ungrouped" }
  | { kind: "archived" }
  | { kind: "named"; key: string };

/** Which NPC list section a stored spelling belongs to. */
function npcGroupSectionKind(
  name: string | null | undefined
): NpcGroupSectionKind {
  const key = npcGroupFoldKey(name);
  if (key === "") return { kind: "ungrouped" };
  if (key === archivedKey) return { kind: "archived" };
  return { kind: "named", key };
}

/** Any spelling that folds to the reserved Archived group. */
export function isArchivedNpcGroup(name: string | null | undefined): boolean {
  return npcGroupFoldKey(name) === archivedKey;
}

/**
 * Name to store on the game link. Blank and Ungrouped store nothing.
 * A later spelling of an existing group keeps the spelling that sorts first.
 * Archived, after the shared fold, is stored as Archived.
 */
export function npcGroupNameToStore(
  candidate: string | null,
  existingSpellings: readonly string[]
): string | null {
  const trimmed = candidate?.trim() ?? "";
  const key = npcGroupFoldKey(trimmed);
  if (key === "") return null;
  if (key === archivedKey) return ARCHIVED_NPC_GROUP;
  const matches = existingSpellings.flatMap((spelling) => {
    const stored = spelling.trim();
    return npcGroupFoldKey(stored) === key ? [stored] : [];
  });
  if (matches.length === 0) return trimmed;
  return spellingThatSortsFirst(matches);
}

export type NpcGroupRenameLink = {
  id: string;
  npcGroup: string | null;
};

export type ResolvedNpcGroupRename =
  | { ok: true; npcGroup: string; linkIds: string[] }
  | {
      ok: false;
      reason: "not_a_group" | "missing" | "ungrouped" | "reserved";
    };

/**
 * Links whose group matches `from`, and the name to store.
 * A new spelling of this group is kept as typed. Joining another group keeps the spelling that sorts first.
 */
export function resolveNpcGroupRename(
  links: readonly NpcGroupRenameLink[],
  from: string,
  to: string
): ResolvedNpcGroupRename {
  if (isArchivedNpcGroup(from) || isArchivedNpcGroup(to)) {
    return { ok: false, reason: "reserved" };
  }

  const fromKey = npcGroupFoldKey(from);
  if (fromKey === "") return { ok: false, reason: "not_a_group" };

  const matching = links.filter(
    (link) => npcGroupFoldKey(link.npcGroup) === fromKey
  );
  if (matching.length === 0) return { ok: false, reason: "missing" };

  const otherSpellings = links.flatMap((link) => {
    if (!link.npcGroup) return [];
    if (npcGroupFoldKey(link.npcGroup) === fromKey) return [];
    return [link.npcGroup];
  });
  const stored = npcGroupNameToStore(to, otherSpellings);
  if (stored === null) return { ok: false, reason: "ungrouped" };

  return {
    ok: true,
    npcGroup: stored,
    linkIds: matching.map((link) => link.id),
  };
}

function sortNpcListEntries<T extends NpcListEntry>(
  entries: readonly T[]
): T[] {
  return [...entries].sort((a, b) => {
    if (a.hasPlayGrant !== b.hasPlayGrant) {
      return a.hasPlayGrant ? -1 : 1;
    }
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
}

/** Sections for the game master page NPC list. Empty sections are omitted. */
export function groupNpcList<T extends NpcListEntry>(
  entries: readonly T[]
): NpcListSection<T>[] {
  const ungrouped: T[] = [];
  const archived: T[] = [];
  const named = new Map<string, { spellings: string[]; entries: T[] }>();

  for (const entry of entries) {
    const section = npcGroupSectionKind(entry.npcGroup);
    if (section.kind === "ungrouped") {
      ungrouped.push(entry);
      continue;
    }
    if (section.kind === "archived") {
      archived.push(entry);
      continue;
    }
    const trimmed = entry.npcGroup?.trim() ?? "";
    const bucket = named.get(section.key);
    if (bucket) {
      bucket.entries.push(entry);
      bucket.spellings.push(trimmed);
    } else {
      named.set(section.key, { spellings: [trimmed], entries: [entry] });
    }
  }

  const namedSections = [...named.values()]
    .map((bucket) => ({
      heading: spellingThatSortsFirst(bucket.spellings),
      entries: sortNpcListEntries(bucket.entries),
    }))
    .sort((a, b) =>
      a.heading.localeCompare(b.heading, undefined, { sensitivity: "base" })
    );

  const sections: NpcListSection<T>[] = [];
  if (ungrouped.length > 0) {
    sections.push({
      heading: UNGROUPED_NPC_HEADING,
      entries: sortNpcListEntries(ungrouped),
    });
  }
  sections.push(...namedSections);
  if (archived.length > 0) {
    sections.push({
      heading: ARCHIVED_NPC_GROUP,
      entries: sortNpcListEntries(archived),
    });
  }
  return sections;
}

export type NpcGroupMenuRow = {
  value: string;
  label: string;
  selected: boolean;
};

/**
 * Rows for the menu a GM uses to assign an NPC group.
 * Ungrouped, New group…, the NPC list's named headings, then Archived.
 * The selected row is the heading for the character's stored group.
 * The menu renders this order and does not sort again.
 */
export function npcGroupMenuRows(
  characterNpcGroups: readonly (string | null)[],
  currentGroup: string | null
): NpcGroupMenuRow[] {
  const entries: NpcListEntry[] = characterNpcGroups.map((npcGroup, index) => ({
    id: String(index),
    name: "",
    npcGroup,
    hasPlayGrant: false,
  }));
  const namedHeadings = groupNpcList(entries)
    .map((section) => section.heading)
    .filter(
      (heading) =>
        heading !== UNGROUPED_NPC_HEADING && heading !== ARCHIVED_NPC_GROUP
    );
  const current = npcGroupSectionKind(currentGroup);
  const selectedValue =
    current.kind === "ungrouped"
      ? ""
      : current.kind === "archived"
        ? ARCHIVED_NPC_GROUP
        : (namedHeadings.find((heading) => {
            const section = npcGroupSectionKind(heading);
            return section.kind === "named" && section.key === current.key;
          }) ?? null);

  return [
    { value: "", label: UNGROUPED_NPC_HEADING },
    { value: NEW_NPC_GROUP_MENU_VALUE, label: "New group…" },
    ...namedHeadings.map((heading) => ({ value: heading, label: heading })),
    { value: ARCHIVED_NPC_GROUP, label: ARCHIVED_NPC_GROUP },
  ].map((row) => ({ ...row, selected: row.value === selectedValue }));
}

/** Flat initiative roll-picker list. Characters in Archived are omitted. */
export function npcRollPickerCandidates<T extends { npcGroup?: string | null }>(
  entries: readonly T[]
): T[] {
  return entries.filter((entry) => !isArchivedNpcGroup(entry.npcGroup));
}

export type NpcListVisibility = "all" | "public" | "private";

/** A list entry plus the game link's visibility. Omitted counts as Public. */
export type NpcListViewEntry = NpcListEntry & {
  isPublic?: boolean | null;
};

export type NpcListOpenState = Readonly<Record<string, boolean>>;

export type NpcListViewSection<T extends NpcListViewEntry = NpcListViewEntry> =
  {
    heading: string;
    /** Key for this tab's open or closed memory. Named groups use their fold key. */
    storageKey: string;
    entries: T[];
    filteredCount: number;
    open: boolean;
  };

/**
 * Identity for remembering open or closed: Ungrouped, Archived, or a named group's fold key.
 * A group whose fold changes does not match the previous key, so it starts open.
 */
export function npcListSectionStorageKey(heading: string): string {
  if (isArchivedNpcGroup(heading)) return ARCHIVED_NPC_GROUP;
  const key = npcGroupFoldKey(heading);
  if (key === "") return UNGROUPED_NPC_HEADING;
  return key;
}

function matchesNpcListVisibility(
  entry: NpcListViewEntry,
  visibility: NpcListVisibility
): boolean {
  if (visibility === "all") return true;
  const isPublic = entry.isPublic !== false;
  return visibility === "public" ? isPublic : !isPublic;
}

function sectionIsOpen(heading: string, openByKey: NpcListOpenState): boolean {
  const storageKey = npcListSectionStorageKey(heading);
  return openByKey[storageKey] ?? storageKey !== ARCHIVED_NPC_GROUP;
}

/**
 * Sections for the Game master page NPC list.
 * Visibility cuts cards inside the existing groups. A group with no matches is omitted.
 * A heading with no stored value starts Archived closed and every other group open.
 */
export function viewNpcList<T extends NpcListViewEntry>(
  entries: readonly T[],
  visibility: NpcListVisibility,
  openByKey: NpcListOpenState = {}
): NpcListViewSection<T>[] {
  const filtered = entries.filter((entry) =>
    matchesNpcListVisibility(entry, visibility)
  );

  return groupNpcList(filtered).map((section) => ({
    heading: section.heading,
    storageKey: npcListSectionStorageKey(section.heading),
    entries: section.entries,
    filteredCount: section.entries.length,
    open: sectionIsOpen(section.heading, openByKey),
  }));
}
