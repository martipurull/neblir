# A favourite weapon may be Official, unique, or custom

The Soldier favourite was an Official weapon id, so a unique or custom weapon could not be chosen. It may be an Official weapon, a unique weapon owned by an Owner of the character, or a custom weapon from a game the character is linked to. It still does not have to be in inventory. Unlinking that game, or deleting the unique or custom record, clears it. Removing Soldier still clears it.

## Considered Options

- **Any held weapon only:** that matches what the character is carrying, and drops the reminder that the favourite is not an inventory row.
- **Official weapons only:** the previous rule. A soldier whose gun is unique or custom has no favourite.

## Consequences

- The pointer is no longer a single Official item id.
- A character port carries the favourite even when the character does not hold it. A custom favourite becomes a unique standalone on import.
