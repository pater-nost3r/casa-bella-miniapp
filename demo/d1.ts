// @ts-nocheck Замена D1 поверх SQLite в памяти: ровно те методы, которыми пользуется Worker.
import initSqlJs from 'sql.js/dist/sql-asm.js';

export async function openD1(...scripts: string[]) {
  const SQL = await initSqlJs(), db = new SQL.Database();
  db.run('PRAGMA foreign_keys = ON'); // в D1 внешние ключи включены всегда
  scripts.forEach(s => db.exec(s));
  const exec = (q, args) => {
    const s = db.prepare(q), results = [];
    try { s.bind(args); while (s.step()) results.push(s.getAsObject()); } finally { s.free(); }
    return { results, success: true, meta: { changes: db.getRowsModified() } };
  };
  const stmt = (q, args = []) => ({
    q, args, bind: (...a) => stmt(q, a), all: async () => exec(q, args), run: async () => exec(q, args),
    first: async col => { const r = exec(q, args).results[0]; return r ? (col ? r[col] : r) : null; },
  });
  return {
    prepare: q => stmt(q),
    batch: async list => { db.run('BEGIN'); try { const r = list.map(s => exec(s.q, s.args)); db.run('COMMIT'); return r; } catch (e) { db.run('ROLLBACK'); throw e; } },
  };
}
