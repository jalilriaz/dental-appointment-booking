# Adopting the migration baseline

On 2027-01-01 the earlier migrations were replaced by one, `20270101000000_baseline`. They could not
build an empty database: nine were only on an older branch, and none created some of the types.

A **new, empty database** needs nothing special:

```bash
pnpm --filter backend exec prisma migrate deploy
```

A **database that already exists** must record the baseline as applied. Its tables and data are not
changed; only the `_prisma_migrations` history table is rewritten. Until this is done, do not run
`migrate dev` on it (`pnpm --filter backend prisma:migrate`): it may offer to reset the database,
which deletes all data.

Run from the repository root, replacing `elitedental` with the database in `backend/.env`.

1. Back it up.

```bash
pg_dump -Fc elitedental -f ~/elitedental-before-baseline.dump
```

2. Check the schema already matches. It must print "No difference detected". If it lists
   differences, stop: this database is behind and must not be marked.

```bash
pnpm --filter backend exec prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma
```

3. Clear the old history.

```bash
psql -d elitedental -c 'DELETE FROM "_prisma_migrations"'
```

4. Record the baseline.

```bash
pnpm --filter backend exec prisma migrate resolve --applied 20270101000000_baseline
```

5. Confirm. It should print "Database schema is up to date!".

```bash
pnpm --filter backend exec prisma migrate status
```

The comparison in step 2 does not look at the no-overlap constraint. Check it is there:

```bash
psql -d elitedental -Atc "select count(*) from pg_constraint where conname = 'Appointment_no_overlap_per_doctor'"
```

It should print `1`.

## Older databases

A database that is behind the current schema (for example one last migrated from
`phase6/role-split`) cannot be marked. Rebuild it empty and load the data you need, or bring it up
to date with SQL you have reviewed first.
