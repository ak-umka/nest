import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { TransactionsLoader } from './transactions.loader.js';
import { Account, Transaction } from './wallet.models.js';

@Resolver(() => Account)
export class AccountResolver {
  constructor(private readonly transactionsLoader: TransactionsLoader) {}

  @ResolveField(() => [Transaction])
  transactions(@Parent() account: Account): Promise<Transaction[]> {
    return this.transactionsLoader.load(account.id);
  }
}
