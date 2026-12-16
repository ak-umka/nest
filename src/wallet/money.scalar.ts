import { CustomScalar, Scalar } from '@nestjs/graphql';
import { GraphQLError, Kind, ValueNode } from 'graphql';
import { Prisma } from '../generated/prisma/client.js';

const MONEY_FORMAT = /^\d{1,16}(\.\d{1,2})?$/;

@Scalar('Money', () => Prisma.Decimal)
export class MoneyScalar implements CustomScalar<string, Prisma.Decimal> {
  description = 'Decimal amount as a string, e.g. "2500.10"';

  serialize(amount: unknown): string {
    if (!Prisma.Decimal.isDecimal(amount)) {
      throw new TypeError('Money must be a Decimal');
    }
    return amount.toFixed(2);
  }

  parseValue(amount: unknown): Prisma.Decimal {
    if (typeof amount !== 'string' || !MONEY_FORMAT.test(amount)) {
      throw new GraphQLError(
        'Money must be a string with up to 2 decimal places, e.g. "10.50"',
      );
    }
    return new Prisma.Decimal(amount);
  }

  parseLiteral(node: ValueNode): Prisma.Decimal {
    return this.parseValue(node.kind === Kind.STRING ? node.value : undefined);
  }
}
