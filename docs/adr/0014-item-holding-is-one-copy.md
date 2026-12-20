# An item holding is one copy

A holding used to be a stack: one row per character and item, with a quantity, so the same item could not be carried and left in a Stash at once, and charges, status, nickname, and equipped slots were shared by every copy. An item holding is now one copy. How many of an item a character has is how many holdings there are, and the sheet groups identical holdings into a Stack so five grenades still read as one row. Vehicle holdings and bot holdings already work this way.

## Considered Options

- **Split stacks, keep quantity:** allow several stacks of one item, split on every move and merge on arrival. The smallest change, but every move needs split and merge rules, and charges, status, nickname, and equip stay shared within a stack.
- **One copy per row, listed flat:** the simplest storage, but five grenades are five rows on the card.
- **One copy per row, grouped as Stacks (chosen):** per-copy whereabouts, charges, status, nickname, and occupied slots, with a compact card. The grouping is display only.

## Consequences

- A Stack is not stored. Holdings join one when they share item, whereabouts (a Stash by its fold), status, and nickname, and none occupies a slot. Charges may differ.
- Moves, gifts, and discards take a count of at most 99 and move the opened copy first, then the oldest copies in its Stack. Nickname, status, charges, and equip change one copy.
- A unique item has at most one holding.
- Slot type and slot cost stay on the item. Mount and install caps count copies.
- Existing stacks are expanded by a one-off migration in a maintenance window: charges split evenly with the remainder to the earliest copies, each equipped copy takes one full set of the item's slot types, and mounted or installed stacks stay in place even over a cap. There is no reverse migration; rollback restores the backup.
- Character port files move to version 2, one holding per copy. Version 1 files still import, expanded by the same rules.
