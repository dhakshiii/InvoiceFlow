// Local adapter for the subset of D1 used by the Worker.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function database(path) {
  const db = new DatabaseSync(path);
  db.exec(readFileSync(new URL('./drizzle/0000_invoices.sql',import.meta.url),'utf8'));
  return {
    close: () => db.close(),
    prepare(sql) {
      const query = db.prepare(sql);
      return {bind: (...args) => ({
        first: () => query.get(...args),
        all: () => ({results:query.all(...args)}),
        run: () => query.run(...args)
      })};
    }
  };
}
