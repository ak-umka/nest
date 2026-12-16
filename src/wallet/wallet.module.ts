import { Module } from '@nestjs/common';
import { AccountResolver } from './account.resolver.js';
import { MoneyScalar } from './money.scalar.js';
import { TransactionsLoader } from './transactions.loader.js';
import { UserResolver } from './user.resolver.js';
import { WalletMutationResolver } from './wallet-mutation.resolver.js';
import { WalletMutationService } from './wallet-mutation.service.js';
import { WalletQueryService } from './wallet-query.service.js';

@Module({
  providers: [
    AccountResolver,
    MoneyScalar,
    TransactionsLoader,
    UserResolver,
    WalletMutationResolver,
    WalletMutationService,
    WalletQueryService,
  ],
})
export class WalletModule {}
