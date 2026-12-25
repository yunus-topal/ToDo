import { openDatabaseSync } from 'expo-sqlite';

import { Repository } from './repository';

const connection = openDatabaseSync('todo.db');

export const repository = new Repository({
  exec: (sql) => connection.execSync(sql),
  run: (sql, params) => void connection.runSync(sql, params),
  all: <T>(sql: string, params: (string | number | null)[]) =>
    connection.getAllSync<T>(sql, params),
});
