import { describe, expect, it } from "vitest";
import {
  groupNpcList,
  NEW_NPC_GROUP_MENU_VALUE,
  npcGroupMenuRows,
  npcListSectionStorageKey,
  npcRollPickerCandidates,
  viewNpcList,
  type NpcListEntry,
  type NpcListViewEntry,
} from "@/app/lib/npcList";

function entry(
  partial: Partial<NpcListEntry> & Pick<NpcListEntry, "id" | "name">
): NpcListEntry {
  return {
    hasPlayGrant: false,
    npcGroup: null,
    ...partial,
  };
}

describe("groupNpcList", () => {
  it("orders Ungrouped first, then named groups A–Z", () => {
    const sections = groupNpcList([
      entry({ id: "z", name: "Zed", npcGroup: "Zeta" }),
      entry({ id: "u", name: "Uma", npcGroup: null }),
      entry({ id: "a", name: "Ann", npcGroup: "alpha" }),
    ]);

    expect(sections.map((section) => section.heading)).toEqual([
      "Ungrouped",
      "alpha",
      "Zeta",
    ]);
  });

  it("omits empty sections", () => {
    const sections = groupNpcList([
      entry({ id: "a", name: "Ann", npcGroup: "alpha" }),
      entry({ id: "b", name: "Bea", npcGroup: "   " }),
    ]);

    expect(sections.map((section) => section.heading)).toEqual([
      "Ungrouped",
      "alpha",
    ]);
    expect(
      sections.map((section) => section.entries.map((row) => row.id))
    ).toEqual([["b"], ["a"]]);
  });

  it("omits Ungrouped when every character has a group", () => {
    const sections = groupNpcList([
      entry({ id: "a", name: "Ann", npcGroup: "alpha" }),
      entry({ id: "b", name: "Bea", npcGroup: "Beta" }),
    ]);

    expect(sections.map((section) => section.heading)).toEqual([
      "alpha",
      "Beta",
    ]);
  });

  it("treats a stored name of Ungrouped as the empty section", () => {
    const sections = groupNpcList([
      entry({ id: "named", name: "Ann", npcGroup: "  Ungrouped " }),
      entry({ id: "plain", name: "Bea", npcGroup: null }),
    ]);

    expect(sections.map((section) => section.heading)).toEqual(["Ungrouped"]);
    expect(sections[0]?.entries.map((row) => row.id)).toEqual([
      "named",
      "plain",
    ]);
  });

  it("puts play-grant characters first, then the others A–Z by name", () => {
    const sections = groupNpcList([
      entry({ id: "zed", name: "Zed", npcGroup: "alpha", hasPlayGrant: false }),
      entry({ id: "ann", name: "ann", npcGroup: "alpha", hasPlayGrant: false }),
      entry({ id: "bea", name: "Bea", npcGroup: "alpha", hasPlayGrant: true }),
      entry({ id: "cy", name: "cy", npcGroup: "alpha", hasPlayGrant: true }),
    ]);

    expect(sections).toHaveLength(1);
    expect(sections[0]?.entries.map((row) => row.id)).toEqual([
      "bea",
      "cy",
      "ann",
      "zed",
    ]);
  });

  it("shows Indira's Crew and Indira Crew as one group under the spelling that sorts first", () => {
    const sections = groupNpcList([
      entry({ id: "possessive", name: "Ann", npcGroup: "Indira's Crew" }),
      entry({ id: "plain", name: "Bea", npcGroup: "Indira Crew" }),
    ]);

    expect(sections.map((section) => section.heading)).toEqual(["Indira Crew"]);
    expect(sections[0]?.entries.map((row) => row.id)).toEqual([
      "possessive",
      "plain",
    ]);
  });

  it("groups names that differ only by case or spaces under the spelling that sorts first", () => {
    const sections = groupNpcList([
      entry({ id: "first", name: "Ann", npcGroup: "Crimson Claws" }),
      entry({ id: "second", name: "Bea", npcGroup: "  crimson   claws " }),
      entry({ id: "other", name: "Cy", npcGroup: "Vestyd" }),
    ]);

    expect(sections.map((section) => section.heading)).toEqual([
      "crimson   claws",
      "Vestyd",
    ]);
    expect(sections[0]?.entries.map((row) => row.id)).toEqual([
      "first",
      "second",
    ]);
  });

  it("pins Archived last, after Ungrouped and named groups", () => {
    const sections = groupNpcList([
      entry({ id: "archived", name: "Ada", npcGroup: "Archived" }),
      entry({ id: "zeta", name: "Zed", npcGroup: "Zeta" }),
      entry({ id: "ungrouped", name: "Uma", npcGroup: null }),
      entry({ id: "alpha", name: "Ann", npcGroup: "alpha" }),
    ]);

    expect(sections.map((section) => section.heading)).toEqual([
      "Ungrouped",
      "alpha",
      "Zeta",
      "Archived",
    ]);
    expect(
      sections.map((section) => section.entries.map((row) => row.id))
    ).toEqual([["ungrouped"], ["alpha"], ["zeta"], ["archived"]]);
  });

  it("omits Archived when it has no members", () => {
    const sections = groupNpcList([
      entry({ id: "a", name: "Ann", npcGroup: "alpha" }),
      entry({ id: "b", name: "Bea", npcGroup: null }),
    ]);

    expect(sections.map((section) => section.heading)).toEqual([
      "Ungrouped",
      "alpha",
    ]);
  });

  it("places any capitalisation of Archived in the Archived section", () => {
    const sections = groupNpcList([
      entry({ id: "lower", name: "Ann", npcGroup: "archived" }),
      entry({ id: "spaced", name: "Bea", npcGroup: "  ARCHIVED " }),
      entry({ id: "named", name: "Cy", npcGroup: "alpha" }),
    ]);

    expect(sections.map((section) => section.heading)).toEqual([
      "alpha",
      "Archived",
    ]);
    expect(sections[1]?.entries.map((row) => row.id)).toEqual([
      "lower",
      "spaced",
    ]);
  });

  it("uses the same heading when case ties, whichever spelling is listed first", () => {
    const lowerFirst = groupNpcList([
      entry({ id: "lower", name: "Ann", npcGroup: "alpha" }),
      entry({ id: "upper", name: "Bea", npcGroup: "Alpha" }),
    ]);
    const upperFirst = groupNpcList([
      entry({ id: "upper", name: "Bea", npcGroup: "Alpha" }),
      entry({ id: "lower", name: "Ann", npcGroup: "alpha" }),
    ]);

    expect(lowerFirst.map((section) => section.heading)).toEqual(["Alpha"]);
    expect(upperFirst.map((section) => section.heading)).toEqual(["Alpha"]);
  });

  it("keeps Guns and Gun as two groups", () => {
    const sections = groupNpcList([
      entry({ id: "guns", name: "Ann", npcGroup: "Guns" }),
      entry({ id: "gun", name: "Bea", npcGroup: "Gun" }),
    ]);

    expect(sections.map((section) => section.heading)).toEqual(["Gun", "Guns"]);
  });

  it("places Archived! and archived's in Archived", () => {
    const sections = groupNpcList([
      entry({ id: "bang", name: "Ann", npcGroup: "Archived!" }),
      entry({ id: "possessive", name: "Bea", npcGroup: "archived's" }),
      entry({ id: "named", name: "Cy", npcGroup: "alpha" }),
    ]);

    expect(sections.map((section) => section.heading)).toEqual([
      "alpha",
      "Archived",
    ]);
    expect(sections[1]?.entries.map((row) => row.id)).toEqual([
      "bang",
      "possessive",
    ]);
  });

  it("places a punctuated Ungrouped spelling in Ungrouped", () => {
    const sections = groupNpcList([
      entry({ id: "bang", name: "Ann", npcGroup: "Ungrouped!" }),
      entry({ id: "possessive", name: "Bea", npcGroup: "ungrouped's" }),
      entry({ id: "plain", name: "Cy", npcGroup: null }),
    ]);

    expect(sections.map((section) => section.heading)).toEqual(["Ungrouped"]);
    expect(sections[0]?.entries.map((row) => row.id)).toEqual([
      "bang",
      "possessive",
      "plain",
    ]);
  });

  it("shows a character with no group under Ungrouped, beside Archived", () => {
    const sections = groupNpcList([
      entry({ id: "back", name: "Bea", npcGroup: null }),
      entry({ id: "set-aside", name: "Ann", npcGroup: "Archived" }),
    ]);

    expect(sections.map((section) => section.heading)).toEqual([
      "Ungrouped",
      "Archived",
    ]);
    expect(sections[0]?.entries.map((row) => row.id)).toEqual(["back"]);
  });
});

function viewEntry(
  partial: Partial<NpcListViewEntry> & Pick<NpcListViewEntry, "id" | "name">
): NpcListViewEntry {
  return {
    hasPlayGrant: false,
    npcGroup: null,
    ...partial,
  };
}

describe("viewNpcList", () => {
  const roster = [
    viewEntry({ id: "uma", name: "Uma", isPublic: true }),
    viewEntry({ id: "ann", name: "Ann", npcGroup: "alpha", isPublic: true }),
    viewEntry({
      id: "bea",
      name: "Bea",
      npcGroup: "alpha",
      isPublic: false,
      hasPlayGrant: true,
    }),
    viewEntry({ id: "zed", name: "Zed", npcGroup: "Zeta", isPublic: false }),
    viewEntry({
      id: "ada",
      name: "Ada",
      npcGroup: "Archived",
      isPublic: true,
    }),
    viewEntry({ id: "cy", name: "Cy", npcGroup: "Archived", isPublic: false }),
  ];

  it("keeps section order for All and includes a private play grant and a public Archived character", () => {
    const sections = viewNpcList(roster, "all", {});

    expect(sections.map((section) => section.heading)).toEqual([
      "Ungrouped",
      "alpha",
      "Zeta",
      "Archived",
    ]);
    expect(
      sections.map((section) => section.entries.map((row) => row.id))
    ).toEqual([["uma"], ["bea", "ann"], ["zed"], ["ada", "cy"]]);
  });

  it("filters to Public and treats a missing visibility as Public", () => {
    const sections = viewNpcList(
      [...roster, viewEntry({ id: "missing", name: "Mia", npcGroup: "alpha" })],
      "public",
      {}
    );

    expect(sections.map((section) => section.heading)).toEqual([
      "Ungrouped",
      "alpha",
      "Archived",
    ]);
    expect(
      sections.map((section) => section.entries.map((row) => row.id))
    ).toEqual([["uma"], ["ann", "missing"], ["ada"]]);
  });

  it("keeps a private play-grant character under Private and omits a public Archived character", () => {
    const sections = viewNpcList(roster, "private", {});

    expect(sections.map((section) => section.heading)).toEqual([
      "alpha",
      "Zeta",
      "Archived",
    ]);
    expect(
      sections.map((section) => section.entries.map((row) => row.id))
    ).toEqual([["bea"], ["zed"], ["cy"]]);
  });

  it("starts Archived closed and every other group open", () => {
    const sections = viewNpcList(roster, "all", {});

    expect(sections.map((section) => [section.heading, section.open])).toEqual([
      ["Ungrouped", true],
      ["alpha", true],
      ["Zeta", true],
      ["Archived", false],
    ]);
  });

  it("uses a stored open or closed value, matched on the group's fold key", () => {
    const sections = viewNpcList(
      [
        viewEntry({ id: "ann", name: "Ann", npcGroup: "Crimson Claws" }),
        viewEntry({ id: "uma", name: "Uma" }),
        viewEntry({
          id: "ada",
          name: "Ada",
          npcGroup: "Archived",
          isPublic: true,
        }),
      ],
      "all",
      {
        [npcListSectionStorageKey("Ungrouped")]: false,
        [npcListSectionStorageKey("  crimson   claws ")]: false,
        [npcListSectionStorageKey("archived")]: true,
      }
    );

    expect(sections.map((section) => section.heading)).toEqual([
      "Ungrouped",
      "Crimson Claws",
      "Archived",
    ]);
    expect(sections.map((section) => section.open)).toEqual([
      false,
      false,
      true,
    ]);
    expect(sections.map((section) => section.storageKey)).toEqual([
      npcListSectionStorageKey("Ungrouped"),
      npcListSectionStorageKey("Crimson Claws"),
      npcListSectionStorageKey("Archived"),
    ]);
  });

  it("remembers open or closed for a possessive spelling on the same fold", () => {
    const sections = viewNpcList(
      [viewEntry({ id: "ann", name: "Ann", npcGroup: "Indira's Crew" })],
      "all",
      { [npcListSectionStorageKey("Indira Crew")]: false }
    );

    expect(sections.map((section) => section.heading)).toEqual([
      "Indira's Crew",
    ]);
    expect(sections[0]?.open).toBe(false);
    expect(sections[0]?.storageKey).toBe(
      npcListSectionStorageKey("Indira Crew")
    );
  });

  it("reports the filtered count while a section is closed", () => {
    const sections = viewNpcList(roster, "public", {
      [npcListSectionStorageKey("alpha")]: false,
    });
    const alpha = sections.find((section) => section.heading === "alpha");

    expect(alpha?.open).toBe(false);
    expect(alpha?.filteredCount).toBe(1);
    expect(alpha?.entries.map((row) => row.id)).toEqual(["ann"]);
  });

  it("returns the same entries the caller passed, including extra fields", () => {
    const entry = {
      ...viewEntry({ id: "ann", name: "Ann", isPublic: true }),
      tag: "kept",
    };
    const sections = viewNpcList([entry], "public");

    expect(sections[0]?.entries[0]).toBe(entry);
  });

  it("omits a group the filter empties, and omits empty Archived", () => {
    const sections = viewNpcList(
      [
        viewEntry({ id: "uma", name: "Uma", isPublic: true }),
        viewEntry({
          id: "ann",
          name: "Ann",
          npcGroup: "alpha",
          isPublic: true,
        }),
        viewEntry({
          id: "zed",
          name: "Zed",
          npcGroup: "Zeta",
          isPublic: false,
        }),
      ],
      "public",
      {}
    );

    expect(sections.map((section) => section.heading)).toEqual([
      "Ungrouped",
      "alpha",
    ]);
  });
});

describe("npcGroupMenuRows", () => {
  it("lists Ungrouped, New group…, named headings, then Archived", () => {
    const rows = npcGroupMenuRows(["Zeta", null, "alpha", "Archived"], null);

    expect(rows.map((row) => [row.label, row.value])).toEqual([
      ["Ungrouped", ""],
      ["New group…", NEW_NPC_GROUP_MENU_VALUE],
      ["alpha", "alpha"],
      ["Zeta", "Zeta"],
      ["Archived", "Archived"],
    ]);
  });

  it("lists only the three sentinels when no named group is stored", () => {
    const rows = npcGroupMenuRows([null, "  ", "Archived"], null);

    expect(rows.map((row) => row.label)).toEqual([
      "Ungrouped",
      "New group…",
      "Archived",
    ]);
  });

  it("places Group 10 before Group 2", () => {
    const rows = npcGroupMenuRows(["Group 2", "Group 10", "Group 1"], null);

    expect(rows.map((row) => row.label)).toEqual([
      "Ungrouped",
      "New group…",
      "Group 1",
      "Group 10",
      "Group 2",
      "Archived",
    ]);
  });

  it("keeps one heading for spellings that differ only by case, and selects it", () => {
    const rows = npcGroupMenuRows(["alpha", "Alpha", "Zeta"], "alpha");

    expect(rows.map((row) => row.label)).toEqual([
      "Ungrouped",
      "New group…",
      "Alpha",
      "Zeta",
      "Archived",
    ]);
    expect(rows.find((row) => row.selected)?.value).toBe("Alpha");
  });

  it("keeps one heading for a possessive spelling, and selects it for the other", () => {
    const rows = npcGroupMenuRows(
      ["Indira's Crew", "Indira Crew"],
      "Indira's Crew"
    );

    expect(rows.map((row) => row.label)).toEqual([
      "Ungrouped",
      "New group…",
      "Indira Crew",
      "Archived",
    ]);
    expect(rows.find((row) => row.selected)?.value).toBe("Indira Crew");
  });

  it("keeps one heading when spacing differs, and selects it for the other spelling", () => {
    const rows = npcGroupMenuRows(
      ["Crimson Claws", "  crimson   claws "],
      "Crimson Claws"
    );

    expect(rows.map((row) => row.label)).toEqual([
      "Ungrouped",
      "New group…",
      "crimson   claws",
      "Archived",
    ]);
    expect(rows.find((row) => row.selected)?.value).toBe("crimson   claws");
  });

  it("selects Archived for a spelling that folds to Archived", () => {
    const rows = npcGroupMenuRows(["alpha", "Archived!"], "archived's");

    expect(rows.map((row) => row.label)).toEqual([
      "Ungrouped",
      "New group…",
      "alpha",
      "Archived",
    ]);
    expect(rows.find((row) => row.selected)?.value).toBe("Archived");
  });

  it("selects Ungrouped for a blank or a spelling that folds to Ungrouped", () => {
    const blank = npcGroupMenuRows(["alpha"], "   ");
    const folded = npcGroupMenuRows(["alpha", "Ungrouped!"], "ungrouped's");

    expect(blank.find((row) => row.selected)?.label).toBe("Ungrouped");
    expect(folded.map((row) => row.label)).toEqual([
      "Ungrouped",
      "New group…",
      "alpha",
      "Archived",
    ]);
    expect(folded.find((row) => row.selected)?.value).toBe("");
  });
});

describe("npcRollPickerCandidates", () => {
  it("is a flat list that omits characters in Archived", () => {
    const candidates = npcRollPickerCandidates([
      entry({ id: "first", name: "Ann", npcGroup: null }),
      entry({ id: "set-aside", name: "Bea", npcGroup: " archived " }),
      entry({ id: "second", name: "Cy", npcGroup: "alpha" }),
      entry({ id: "also", name: "Dee", npcGroup: "ARCHIVED" }),
    ]);

    expect(candidates.map((row) => row.id)).toEqual(["first", "second"]);
  });

  it("omits Archived! and archived's", () => {
    const candidates = npcRollPickerCandidates([
      entry({ id: "bang", name: "Ann", npcGroup: "Archived!" }),
      entry({ id: "possessive", name: "Bea", npcGroup: "archived's" }),
      entry({ id: "named", name: "Cy", npcGroup: "alpha" }),
    ]);

    expect(candidates.map((row) => row.id)).toEqual(["named"]);
  });
});
