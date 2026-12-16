import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Account, MonthlyStats, Transaction, User } from './wallet.models.js';

@Injectable()
export class WalletQueryService {
  constructor(private readonly prisma: PrismaService) {}

  findUser(name: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { name } });
  }

  findAccounts(userId: number): Promise<Account[]> {
    return this.selectAccounts(this.prisma, Prisma.sql`a.user_id = ${userId}`);
  }

  // A hold is closed by any child transaction: COMPLETED captures it (possibly
  // for a different amount), FAILED releases it.
  selectAccounts(
    db: Prisma.TransactionClient,
    condition: Prisma.Sql,
  ): Promise<Account[]> {
    return db.$queryRaw<Account[]>`
      SELECT a.id, a.currency,
        incoming.completed - outgoing.completed AS balance,
        incoming.completed - outgoing.completed - outgoing.held AS available
      FROM accounts a
      CROSS JOIN LATERAL (
        SELECT COALESCE(SUM(t.amount), 0) AS completed
        FROM transactions t
        WHERE t.account_to = a.id AND t.status = 'COMPLETED'
      ) incoming
      CROSS JOIN LATERAL (
        SELECT
          COALESCE(SUM(t.amount) FILTER (WHERE t.status = 'COMPLETED'), 0) AS completed,
          COALESCE(SUM(t.amount) FILTER (
            WHERE t.status = 'HELD' AND NOT EXISTS (
              SELECT 1 FROM transactions child
              WHERE child.parent_id = t.id AND child.status <> 'HELD'
            )
          ), 0) AS held
        FROM transactions t
        WHERE t.account_from = a.id
      ) outgoing
      WHERE ${condition}
      ORDER BY a.id`;
  }

  findTransactions(accountIds: number[]): Promise<Transaction[]> {
    return this.prisma.transaction.findMany({
      where: {
        OR: [
          { accountFromId: { in: accountIds } },
          { accountToId: { in: accountIds } },
        ],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  // Transfers between the user's own accounts are neither income nor expense.
  findMonthlyStats(userId: number): Promise<MonthlyStats[]> {
    return this.prisma.$queryRaw<MonthlyStats[]>`
      WITH entries AS (
        SELECT a.currency, t.created_at, t.amount AS income, 0 AS expense
        FROM accounts a
        JOIN transactions t ON t.account_to = a.id
        LEFT JOIN accounts sender ON sender.id = t.account_from
        WHERE a.user_id = ${userId} AND t.status = 'COMPLETED'
          AND sender.user_id IS DISTINCT FROM a.user_id
        UNION ALL
        SELECT a.currency, t.created_at, 0, t.amount
        FROM accounts a
        JOIN transactions t ON t.account_from = a.id
        LEFT JOIN accounts recipient ON recipient.id = t.account_to
        WHERE a.user_id = ${userId} AND t.status = 'COMPLETED'
          AND recipient.user_id IS DISTINCT FROM a.user_id
      )
      SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month, currency,
        SUM(income) AS income, SUM(expense) AS expense, COUNT(*)::int AS count
      FROM entries
      GROUP BY month, currency
      ORDER BY month, currency`;
  }
}
