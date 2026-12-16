# Decisions

Why this project is built the way it is.


## Money type

Chosen: `NUMERIC(18, 2)` in the database, `Decimal` in TypeScript, a string in
GraphQL (`prisma/schema.prisma`, `src/wallet/money.scalar.ts`).

Float stores decimal fractions approximately, so sums get a tail: 0.1 + 0.2
gives 0.30000000000000004. Decimal keeps the amount exactly as it is. Integer
cents in BigInt would also be exact, but every amount would need converting on
the way in and out. The API returns a string because a JSON number can be
changed on the way: 2500.10 becomes 2500.1, and the client reads it as a float
again. With Float, the balances in the README could have such tails.


## Primary keys and seed data

Chosen: `SERIAL` ids, sequences moved past the seeded ids with `setval`
(`prisma/migrations/20261216120000_wallet_constraints`).

The seed inserts explicit ids, and that does not move the `SERIAL` sequences.
The first insert would get id 1 and fail with a duplicate key error. `setval`
moves each sequence to the current maximum id. UUIDs would avoid this and are
harder to guess, but the seed already uses integers, so I kept them.


## Balance and available

Chosen: `balance` is the sum of `COMPLETED` transactions, `available` also
subtracts outgoing `HELD` ones that have no `COMPLETED` or `FAILED` child
(`src/wallet/wallet-query.service.ts`).

Only `COMPLETED` transactions change the balance. An outgoing hold reserves
money until it has a child: `COMPLETED` captures it, `FAILED` releases it. If
the captured amount is smaller, I treat the rest as released. Incoming holds are
not counted, because that money has not arrived. Example: Alice's account 101
has 5723.68, and hold 22 for 300.00 is still open, so 5423.68 is available.
Hold 23 for 80.00 was captured as 64.50 and no longer reserves anything.


## Monthly stats

Chosen: UTC months, one row per month and currency, own-account transfers
excluded, refunds counted as income in the month they arrive
(`src/wallet/wallet-query.service.ts`).

Months are cut in UTC, so the result does not depend on the server time zone.
Transfers between a user's own accounts are skipped: the money did not come in
or go out. A refund or chargeback is income in the month it arrives; subtracting
it from expense would make Alice's EUR expense for March negative. There are no
exchange rates in the data, so currencies are not added together. Each month has
one row per currency, and I added a `currency` field to tell them apart.


## Mutations and concurrency

Chosen: `SELECT ... FOR UPDATE` on the accounts in id order, balance check and
insert in one transaction, unique `idempotency_key`
(`src/wallet/wallet-mutation.service.ts`).

Both replicas share only the database, so the lock has to be there. The second
request waits on the account row, then reads the balance again and sees the
first withdrawal. Accounts are locked in id order, so opposite transfers cannot
deadlock. The idempotency key makes a retried request return the first result.
`SERIALIZABLE` would also work but needs retries. The cost of my choice is that
operations on one account run one after another, and the balance is summed from
its whole history. With long histories I would store the balance in `accounts`.


## Nested data in GraphQL

Chosen: field resolvers, balances aggregated in SQL, transactions batched with
DataLoader (`src/wallet/*.resolver.ts`, `src/wallet/transactions.loader.ts`).

Field resolvers run only for the fields the client asked for. The README query
makes four SQL queries: the user, the accounts with balances, the transactions
of all accounts together, and the monthly stats. Without transactions it makes
three. Loading all rows and summing them in TypeScript would be simpler, but it
reads the whole history even when only the balance is needed. `transactions` has
no pagination yet; a long history would need it.


## Database initialization

Chosen: a one-off `migrate` service; the replicas start after it succeeds
(`docker-compose.yml`).

The `migrate` service runs `prisma migrate deploy` once, and both replicas wait
until it succeeds. If it fails, the app does not start. Running it in every
replica is also safe, because Prisma takes a database lock, but then the app
image needs the Prisma CLI. In Kubernetes I would run it as a Job before the
rollout.


## Dockerfile

Chosen: multi-stage build; the final image has only `dist` and production
dependencies, 280 MB (`Dockerfile`).

The final image has Node, `dist` and production dependencies. The compiler and
the Prisma CLI stay in the build stage, and the app does not run as root. The
image is 280 MB, and a replica answers the health check about one second after the
container starts.


## Template conventions

Chosen: the convention files are kept as they came with the template. The code
departs from the `architecture`, `wallet`, `nestjs-graphql`, `docker`,
`testing`, `prisma` (committed client) and `nestjs` (port) skills.

I kept the parts that fit: schema and data changes as migrations, shutdown
hooks, and not editing applied migrations. I did not follow
the in-memory locks and cache, because nginx does not pin clients to a replica
and each replica has its own memory. Amounts as `number` lose precision.
Microservices and CQRS are too much for one query and three mutations.


## What I delegated

Chosen: tests and first drafts of the docs.

To speed up development, I used an AI assistant (Claude Code). It reviewed the 
codebase and wrote the tests and README. I created the repository, set
the scope and approved the plan, including the rules for monthly stats and
refunds. The result was checked by the tests against two running replicas and by
recalculating the balances and stats from the seed data separately. I am also
rebuilding the project by hand from the template to understand every part.
