// Napodobení D1 bindingu přes REST API Cloudflare (jen pro lokální vývoj a porovnání s původním webem).
// CLOUDFLARE_API_TOKEN a CLOUDFLARE_ACCOUNT_ID z prostředí.
const ACC = process.env.CLOUDFLARE_ACCOUNT_ID;
const DBID = '93eac36d-9e25-4230-ba95-d2abd2fafb5b';
async function query(sql, params) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACC}/d1/database/${DBID}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql, params }),
  });
  const d = await r.json();
  if (!d.success) throw new Error(JSON.stringify(d.errors) + '\n' + sql);
  return d.result[0];
}
class Stmt {
  constructor(sql, params = []) { this.sql = sql; this.params = params; }
  bind(...p) { return new Stmt(this.sql, p); }
  async all() { const r = await query(this.sql, this.params); return { results: r.results, meta: r.meta }; }
  async first(col) { const r = (await this.all()).results[0] ?? null; return col && r ? r[col] : r; }
  async run() { return this.all(); }
}
export const restDB = { prepare: (sql) => new Stmt(sql), batch: async (stmts) => Promise.all(stmts.map((s) => s.all())) };
