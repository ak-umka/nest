import { Injectable, Scope } from '@nestjs/common';
import DataLoader from 'dataloader';
import { WalletQueryService } from './wallet-query.service.js';
import { Transaction } from './wallet.models.js';

@Injectable({ scope: Scope.REQUEST })
export class TransactionsLoader extends DataLoader<number, Transaction[]> {
  constructor(walletQuery: WalletQueryService) {
    super(async (accountIds) => {
      const transactions = await walletQuery.findTransactions([...accountIds]);
      return accountIds.map((accountId) =>
        transactions.filter(
          ({ accountFromId, accountToId }) =>
            accountFromId === accountId || accountToId === accountId,
        ),
      );
    });
  }
}
