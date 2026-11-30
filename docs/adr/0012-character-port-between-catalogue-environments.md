# A character port copies one character between catalogue environments

Catalogue sync copies Official rows and does not copy characters. A super admin builds a character in development and plays it in production, so a character port is a separate super-admin file. Import always creates a new character whose only Owner is that super admin, and the character is not linked to a game. Official references stay ids, and a missing id writes nothing. Unique records are recreated for the importer. A custom holding, and a custom favourite weapon, are recreated as unique standalones. The portrait and other images that are not Official art travel in the file and land in the destination environment bucket. Game links, NPC groups, play grants, owner ids, rolls, and initiative do not travel.

## Considered Options

- **Extend Catalogue sync to push characters:** that would copy games, owners, and custom templates into production, which sync is built to avoid.
- **Official-only sheet, drop gear:** the character arrives without the inventory it was built to play with.
- **Require a destination game and recreate custom templates there:** import could not finish from My Characters before a game exists.

## Consequences

- A second import does not update the first.
- A favourite weapon travels even when the character does not hold it. An Official favourite stays an Official id. A unique favourite is recreated and the new character points at it. A custom favourite becomes a unique standalone.
- Export is on the character sheet and import is on My Characters. Both are visible only to a super admin.
