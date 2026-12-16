import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

const API_URL = process.env.API_URL ?? 'http://localhost:3000/graphql';

interface GraphQLResponse {
  data: Record<string, { id: number }> | null;
  errors?: { message: string }[];
}

async function request(query: string): Promise<GraphQLResponse> {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  return (await response.json()) as GraphQLResponse;
}

async function balanceOf(userName: string): Promise<string> {
  const { data } = await request(
    `{ user(name: "${userName}") { accounts { balance } } }`,
  );
  const user = data?.user as unknown as { accounts: { balance: string }[] };
  return user.accounts[0].balance;
}

const deposit = (accountId: number, amount: string, key = randomUUID()) =>
  request(
    `mutation { deposit(accountId: ${accountId}, amount: "${amount}", idempotencyKey: "${key}") { id } }`,
  );

const withdraw = (accountId: number, amount: string, key = randomUUID()) =>
  request(
    `mutation { withdraw(accountId: ${accountId}, amount: "${amount}", idempotencyKey: "${key}") { id } }`,
  );

const transfer = (from: number, to: number, amount: string) =>
  request(
    `mutation { transfer(accountFromId: ${from}, accountToId: ${to}, amount: "${amount}", idempotencyKey: "${randomUUID()}") { id } }`,
  );

// Accounts of users that the README output does not include.
const ALICE_JR = 1001;
const CHARLOTTE = 501;
const ACME_EUR = 702;

test('concurrent withdrawals do not overdraw the account', async () => {
  const before = await balanceOf('Alice Jr');
  if (before !== '0.00') await withdraw(ALICE_JR, before);
  await deposit(ALICE_JR, '100.00');

  const responses = await Promise.all(
    Array.from({ length: 50 }, () => withdraw(ALICE_JR, '10.00')),
  );

  const rejected = responses.flatMap(({ errors }) => errors ?? []);
  assert.equal(rejected.length, 40);
  assert.ok(rejected.every(({ message }) => message === 'Insufficient funds'));
  assert.equal(await balanceOf('Alice Jr'), '0.00');
});

test('opposite transfers do not deadlock', async () => {
  await deposit(ALICE_JR, '50.00');
  await deposit(CHARLOTTE, '50.00');
  const before = await balanceOf('Alice Jr');

  const responses = await Promise.all(
    Array.from({ length: 40 }, (_, index) =>
      index % 2
        ? transfer(ALICE_JR, CHARLOTTE, '1.00')
        : transfer(CHARLOTTE, ALICE_JR, '1.00'),
    ),
  );

  assert.ok(responses.every(({ errors }) => errors === undefined));
  assert.equal(await balanceOf('Alice Jr'), before);
});

test('repeated idempotency key records one transaction', async () => {
  const key = randomUUID();
  const before = Number(await balanceOf('Alice Jr'));

  const responses = await Promise.all(
    Array.from({ length: 10 }, () => deposit(ALICE_JR, '5.00', key)),
  );

  const ids = new Set(responses.map(({ data }) => data?.deposit.id));
  assert.equal(ids.size, 1);
  assert.equal(Number(await balanceOf('Alice Jr')), before + 5);

  const reused = await deposit(ALICE_JR, '6.00', key);
  assert.equal(reused.errors?.[0].message, 'Idempotency key is already used');
});

test('invalid operations are rejected', async () => {
  const rejections = await Promise.all([
    deposit(ALICE_JR, '0'),
    deposit(ALICE_JR, '-1'),
    deposit(ALICE_JR, '0.001'),
    deposit(999999, '1.00'),
    transfer(ALICE_JR, ALICE_JR, '1.00'),
    transfer(ALICE_JR, ACME_EUR, '1.00'),
  ]);
  assert.deepEqual(
    rejections.map(({ errors }) => errors?.[0].message.split(',')[0]),
    [
      'Amount must be positive',
      'Money must be a string with up to 2 decimal places',
      'Money must be a string with up to 2 decimal places',
      'Account 999999 not found',
      'Cannot transfer to the same account',
      'Accounts have different currencies',
    ],
  );
});
