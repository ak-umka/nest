ALTER TABLE "transactions" ALTER COLUMN "amount" TYPE DECIMAL(18,2);
ALTER TABLE "transactions" ALTER COLUMN "created_at" SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "transactions" ADD COLUMN "idempotency_key" VARCHAR(255);

ALTER TABLE "transactions" ADD CONSTRAINT "transactions_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_accounts_valid"
  CHECK (num_nonnulls("account_from", "account_to") > 0 AND "account_from" IS DISTINCT FROM "account_to");

CREATE UNIQUE INDEX "users_name_key" ON "users"("name");
CREATE INDEX "accounts_user_id_idx" ON "accounts"("user_id");
CREATE UNIQUE INDEX "transactions_idempotency_key_key" ON "transactions"("idempotency_key");
CREATE INDEX "transactions_account_from_idx" ON "transactions"("account_from");
CREATE INDEX "transactions_account_to_idx" ON "transactions"("account_to");
CREATE INDEX "transactions_parent_id_idx" ON "transactions"("parent_id");

-- The seed inserts explicit ids, so the sequences still point at 1.
SELECT setval(pg_get_serial_sequence('users', 'id'), (SELECT MAX("id") FROM "users"));
SELECT setval(pg_get_serial_sequence('accounts', 'id'), (SELECT MAX("id") FROM "accounts"));
SELECT setval(pg_get_serial_sequence('transactions', 'id'), (SELECT MAX("id") FROM "transactions"));
