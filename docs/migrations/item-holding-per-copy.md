# Runbook: item holding per copy

Expands every item holding with a quantity above 1 into that many holdings of one copy each. Decision and rules: [ADR 0014](../adr/0014-item-holding-is-one-copy.md). Issue: [#172](https://github.com/martipurull/neblir/issues/172).

Run the same steps three times, in this order:

1. **Local rehearsal** on a local MongoDB restored from a production dump.
2. **Development**, on the development database's own data.
3. **Production**, in a maintenance window.

Do not restore a production dump over the development database. It would replace development's own characters and Official catalogue edits.

## What the script does

Script: `prisma/scripts/migrateItemHoldingPerCopy.ts` (`npm run prisma:migrate:item-holding-per-copy`).

For every `ItemCharacter` document with `quantity` above 1:

- The original document becomes the first copy. It keeps its id, whereabouts, recorded game, nickname, status, and any `VehicleMountedItem` or `BotInstalledItem` link. Roll events, Discord outbox entries, and mount and install links keep pointing at a real holding.
- `quantity − 1` new documents are inserted with the same character, item, whereabouts, recorded game, nickname, and status.
- Charges are split evenly across the copies, and the remainder goes to the earliest copies. The original document is earliest. A pool of 6 over 5 copies becomes 2, 1, 1, 1, 1.
- Occupied slots (`equipSlots`, `botEquipSlots`) are given out one full set of the item's slot types per copy, in copy order, using the same instance counting as equip. Leftover slots that do not make a full set go to one more copy, so the character's occupied slots are the same before and after. `isEquipped` follows each copy's slots.
- A mounted or bot-installed stack stays mounted or installed. The new copies get the same whereabouts, even when that puts the vehicle or bot over its mount or install cap. Nothing is moved to carried or cargo.
- Every document it writes has `quantity: 1`.

A holding whose item no longer resolves (a deleted Custom or Unique item) is still expanded. Charges are split as stored, and occupied slots go one per copy. The holding is listed in the report.

The script reads the database name from `MONGODB_URI` and refuses to run unless `--expect-db=<name>` matches it. There is no default database.

| Flag                 | Effect                                                                                                                                                         |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _(none)_             | Dry run. Reads only, prints the report.                                                                                                                        |
| `--expect-db=<name>` | Required. Must equal the database in `MONGODB_URI`.                                                                                                            |
| `--report=<path>`    | Also writes the report as JSON.                                                                                                                                |
| `--apply`            | Writes. Idempotent: a holding already at quantity 1 is skipped, so a second run changes nothing.                                                               |
| `--prune-old`        | Separate, later run. Reports documents whose `quantity` is 1. With `--apply`, removes that field. Refuses to run while any holding still has quantity above 1. |

### Report

- Holdings scanned; holdings with quantity above 1; copies to create; total copies after.
- Per character and item: the quantity before and the number of copies after. These must be equal.
- Charge splits: holding id, pool, maxUses, the per-copy values.
- Slot assignment: holding id, slots before, slots per copy after, and any leftover slots given to an extra copy.
- Over-cap vehicles and bots after expansion: holding id, count, cap.
- Holdings whose item does not resolve.
- On `--apply`: documents inserted, documents updated, and an invariant check that the number of copies per character and item equals the quantity sum before.

## Before any run

- Use Node 22.12+, and install dependencies with `npm ci` on the branch that contains the script.
- Have `mongodump` and `mongorestore` (MongoDB Database Tools) installed.
- Export `MONGODB_URI` in the shell used for the run. Confirm which database it points at: `mongosh "$MONGODB_URI" --eval 'db.getName()'`.
- Save dumps and reports outside the repository. They contain user data. Delete them once the release has settled.

## 1. Local rehearsal

1. Start a local MongoDB as a replica set, which Prisma needs for transactions. For example: `docker run -d --name neblir-mongo -p 27017:27017 mongo:7 --replSet rs0`, then `docker exec neblir-mongo mongosh --eval 'rs.initiate()'`.
2. Dump production, read only: `mongodump --uri "<production MONGODB_URI>" --out ~/neblir-dumps/prod-<date>`.
3. Restore it under a local database name: `mongorestore --uri "mongodb://localhost:27017/?replicaSet=rs0" --nsFrom '<prod db>.*' --nsTo 'neblir-rehearsal.*' ~/neblir-dumps/prod-<date>`.
4. In a shell used only for this, export `MONGODB_URI=mongodb://localhost:27017/neblir-rehearsal?replicaSet=rs0` and `CATALOGUE_ENVIRONMENT=local`. Prisma and the script load `.env`, which must not override that export. Confirm with `mongosh "$MONGODB_URI" --eval 'db.getName()'`.
5. On the new-release branch, run `npm run prisma:push`. This drops the unique index on character, source, and item, and adds the non-unique one.
6. Dry run: `npm run prisma:migrate:item-holding-per-copy -- --expect-db=neblir-rehearsal --report=~/neblir-dumps/rehearsal-dry.json`. Read the report. Check a few charge splits and slot assignments by hand against the stacks they came from.
7. Apply: `... -- --expect-db=neblir-rehearsal --apply --report=~/neblir-dumps/rehearsal-apply.json`. The invariant check must pass.
8. Run it again with `--apply`. It must report 0 holdings to expand.
9. Run the app against this database (`npm run dev`) and go through [Verify](#verify).
10. Practise [Rollback](#rollback) once here: restore, run the old release's `prisma:push`, and check the old sheet loads.

## 2. Development

1. Dump development: `mongodump --uri "<development MONGODB_URI>" --out ~/neblir-dumps/dev-<date>`.
2. Set `MONGODB_URI` to development. Run `prisma:push` from the new-release branch.
3. Dry run with `--expect-db=<development db>`, then `--apply`, then rerun to confirm idempotence.
4. Deploy the new release to development or preview, and go through [Verify](#verify).

## 3. Production

Choose a time when no game session is running, and tell the players. The app has no maintenance mode. Between step 3 and step 6, the old release reads expanded data. It tolerates this: every holding has quantity 1, and the old lookups find one of them. Still keep the gap to minutes, and make no inventory changes during it.

1. Confirm the new release is built and ready to promote, and that the local and development runs passed.
2. Full backup: `mongodump --uri "<production MONGODB_URI>" --out ~/neblir-dumps/prod-<date>-pre-migration`. Check the dump has `ItemCharacter`, `VehicleMountedItem`, and `BotInstalledItem`.
3. Set `MONGODB_URI` to production. Run `npm run prisma:push` from the new-release branch.
4. Dry run with `--expect-db=<production db> --report=...`. Compare the counts with the local rehearsal. Production may have changed since the dump, so they should be close, not identical. Stop if anything is unexpected.
5. Run `--apply --report=...`. The invariant check must pass. Rerun `--apply` and confirm 0 to expand.
6. Promote the new release.
7. Go through [Verify](#verify) on production.
8. Keep the pre-migration dump until the release has settled.

## Verify

- A character that had a stack of 5 grenades shows one closed Stack, with Qty 5 and the total weight. Opening it lists 5 rows.
- A stack with charges shows per-copy charges that add up to the old pool.
- A character with two equipped copies of one weapon shows two equipped rows, and two numbered weapon options in the attack roll.
- A Stash drawer still holds the same items, with Stacks inside.
- A vehicle with an over-cap mount shows the count against the cap in the warning colour, and refuses a further mount.
- Give 2 of a Stack of 5: the giver keeps 3 in place, and the recipient gets 2 carried.
- Leave 1 of a carried Stack in a Stash: 1 moves, and the rest stay carried.
- Character port export is version 2. Importing a version 1 file expands its stacks.
- Carry weight on the card matches the weight before migration.

## Rollback

There is no reverse script. Once copies diverge, by being moved, damaged, or given away, they cannot be merged back truthfully.

1. Redeploy the previous release.
2. Restore the three collections from the pre-migration dump: `mongorestore --uri "<MONGODB_URI>" --drop --nsInclude '<db>.ItemCharacter' --nsInclude '<db>.VehicleMountedItem' --nsInclude '<db>.BotInstalledItem' <dump dir>`.
3. From the previous release, run `npm run prisma:push` to recreate the unique index. It succeeds only after the restore, because expanded copies would violate it.
4. Check a character sheet with stacks.

Any inventory change made after the migration is lost by a rollback. Decide quickly.

## Later: prune the old field

Once the release has been live for at least two sessions with no rollback, run `--prune-old --expect-db=<db>` on each database, then again with `--apply`. It removes `quantity` from documents where it is 1. Until then, the field is ignored by the new release and kept for rollback.
