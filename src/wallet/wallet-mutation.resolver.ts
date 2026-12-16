import { Args, Int, Mutation, Resolver } from '@nestjs/graphql';
import { Prisma } from '../generated/prisma/client.js';
import { WalletMutationService } from './wallet-mutation.service.js';
import { Transaction } from './wallet.models.js';

@Resolver()
export class WalletMutationResolver {
  constructor(private readonly walletMutation: WalletMutationService) {}

  @Mutation(() => Transaction)
  deposit(
    @Args('accountId', { type: () => Int }) accountId: number,
    @Args('amount', { type: () => Prisma.Decimal }) amount: Prisma.Decimal,
    @Args('idempotencyKey') idempotencyKey: string,
  ): Promise<Transaction> {
    return this.walletMutation.moveMoney({
      accountFromId: null,
      accountToId: accountId,
      amount,
      idempotencyKey,
    });
  }

  @Mutation(() => Transaction)
  withdraw(
    @Args('accountId', { type: () => Int }) accountId: number,
    @Args('amount', { type: () => Prisma.Decimal }) amount: Prisma.Decimal,
    @Args('idempotencyKey') idempotencyKey: string,
  ): Promise<Transaction> {
    return this.walletMutation.moveMoney({
      accountFromId: accountId,
      accountToId: null,
      amount,
      idempotencyKey,
    });
  }

  @Mutation(() => Transaction)
  transfer(
    @Args('accountFromId', { type: () => Int }) accountFromId: number,
    @Args('accountToId', { type: () => Int }) accountToId: number,
    @Args('amount', { type: () => Prisma.Decimal }) amount: Prisma.Decimal,
    @Args('idempotencyKey') idempotencyKey: string,
  ): Promise<Transaction> {
    return this.walletMutation.moveMoney({
      accountFromId,
      accountToId,
      amount,
      idempotencyKey,
    });
  }
}
