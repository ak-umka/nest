import { Field, Int, ObjectType, registerEnumType } from '@nestjs/graphql';
import { Prisma, TransactionStatus } from '../generated/prisma/client.js';

registerEnumType(TransactionStatus, { name: 'TransactionStatus' });

@ObjectType()
export class User {
  @Field(() => Int)
  id!: number;

  @Field()
  name!: string;
}

@ObjectType()
export class Account {
  @Field(() => Int)
  id!: number;

  @Field()
  currency!: string;

  @Field(() => Prisma.Decimal, { description: 'Sum of completed transactions' })
  balance!: Prisma.Decimal;

  @Field(() => Prisma.Decimal, {
    description: 'Balance minus outgoing holds that are still open',
  })
  available!: Prisma.Decimal;
}

@ObjectType()
export class Transaction {
  @Field(() => Int)
  id!: number;

  @Field(() => Int, { nullable: true })
  accountFromId!: number | null;

  @Field(() => Int, { nullable: true })
  accountToId!: number | null;

  @Field(() => Prisma.Decimal)
  amount!: Prisma.Decimal;

  @Field(() => TransactionStatus)
  status!: TransactionStatus;

  @Field()
  createdAt!: Date;
}

@ObjectType({ description: 'Totals for one UTC month in one currency' })
export class MonthlyStats {
  @Field({ description: 'YYYY-MM' })
  month!: string;

  @Field()
  currency!: string;

  @Field(() => Prisma.Decimal)
  income!: Prisma.Decimal;

  @Field(() => Prisma.Decimal)
  expense!: Prisma.Decimal;

  @Field(() => Int)
  count!: number;
}
