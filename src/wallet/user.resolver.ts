import { Args, Parent, Query, ResolveField, Resolver } from '@nestjs/graphql';
import { WalletQueryService } from './wallet-query.service.js';
import { Account, MonthlyStats, User } from './wallet.models.js';

@Resolver(() => User)
export class UserResolver {
  constructor(private readonly walletQuery: WalletQueryService) {}

  @Query(() => User, { nullable: true })
  user(@Args('name') name: string): Promise<User | null> {
    return this.walletQuery.findUser(name);
  }

  @ResolveField(() => [Account])
  accounts(@Parent() user: User): Promise<Account[]> {
    return this.walletQuery.findAccounts(user.id);
  }

  @ResolveField(() => [MonthlyStats])
  monthlyStats(@Parent() user: User): Promise<MonthlyStats[]> {
    return this.walletQuery.findMonthlyStats(user.id);
  }
}
