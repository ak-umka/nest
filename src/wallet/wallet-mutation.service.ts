import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { WalletQueryService } from './wallet-query.service.js';
import { Transaction } from './wallet.models.js';

interface MoneyMovement {
  accountFromId: number | null;
  accountToId: number | null;
  amount: Prisma.Decimal;
  idempotencyKey: string;
}

@Injectable()
export class WalletMutationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly walletQuery: WalletQueryService,
  ) {}

  async moveMoney(movement: MoneyMovement): Promise<Transaction> {
    const { accountFromId, accountToId, amount, idempotencyKey } = movement;
    if (amount.lte(0)) {
      throw new BadRequestException('Amount must be positive');
    }
    if (idempotencyKey.length < 1 || idempotencyKey.length > 255) {
      throw new BadRequestException(
        'Idempotency key must be 1 to 255 characters long',
      );
    }
    if (accountFromId === accountToId) {
      throw new BadRequestException('Cannot transfer to the same account');
    }

    try {
      return await this.prisma.$transaction(
        (tx) => this.lockAndRecord(tx, movement),
        { maxWait: 10_000, timeout: 10_000 },
      );
    } catch (error) {
      // The same key was used concurrently for a different pair of accounts,
      // so the row locks did not put the two requests in order.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException('Idempotency key is already used');
      }
      throw error;
    }
  }

  private async lockAndRecord(
    tx: Prisma.TransactionClient,
    { accountFromId, accountToId, amount, idempotencyKey }: MoneyMovement,
  ): Promise<Transaction> {
    const accountIds = [accountFromId, accountToId].filter((id) => id !== null);
    // Locking in id order keeps opposite transfers from deadlocking.
    const accounts = await tx.$queryRaw<{ id: number; currency: string }[]>`
      SELECT id, currency FROM accounts
      WHERE id IN (${Prisma.join(accountIds)})
      ORDER BY id
      FOR UPDATE`;

    const missingId = accountIds.find(
      (id) => !accounts.some((account) => account.id === id),
    );
    if (missingId !== undefined) {
      throw new BadRequestException(`Account ${missingId} not found`);
    }

    const recorded = await tx.transaction.findUnique({
      where: { idempotencyKey },
    });
    if (recorded) {
      if (
        recorded.accountFromId !== accountFromId ||
        recorded.accountToId !== accountToId ||
        !recorded.amount.equals(amount)
      ) {
        throw new BadRequestException('Idempotency key is already used');
      }
      return recorded;
    }

    if (accounts.some(({ currency }) => currency !== accounts[0].currency)) {
      throw new BadRequestException('Accounts have different currencies');
    }

    if (accountFromId !== null) {
      const [sender] = await this.walletQuery.selectAccounts(
        tx,
        Prisma.sql`a.id = ${accountFromId}`,
      );
      if (sender.available.lt(amount)) {
        throw new BadRequestException('Insufficient funds');
      }
    }

    return tx.transaction.create({
      data: {
        accountFromId,
        accountToId,
        amount,
        idempotencyKey,
        status: 'COMPLETED',
      },
    });
  }
}
