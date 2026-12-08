import pgPromise from 'pg-promise';

export const pgp = pgPromise();

// Parse at the boundary so the API returns JSON numbers, not strings.
// numeric(12,2)/(14,2) and our bigint ids/counts/sums all fit safely in a JS number.
pgp.pg.types.setTypeParser(pgp.pg.types.builtins.NUMERIC, parseFloat);
pgp.pg.types.setTypeParser(pgp.pg.types.builtins.INT8, (v: string) => parseInt(v, 10));

export type Db = pgPromise.IDatabase<object>;

export function createDb(url: string): Db {
  return pgp(url);
}
