// Cetak struktur database aktual ke docs/schema-database.md (setara "\d" di psql).
// Pakai: node scripts/describe-db.js
// Sumber konfigurasi: .env (DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME).
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const sequelize = require('../config/database');

const URUT = [
  'users', 'refresh_tokens', 'kolam', 'bookings', 'kategori', 'produk_kantin',
  'keranjang_belanja', 'pesanan', 'detail_pesanan', 'transaksi',
];

const tipeRingkas = (k) => {
  if (k.data_type === 'USER-DEFINED') return k.udt_name;
  if (k.data_type === 'character varying') return 'varchar';
  if (k.data_type === 'timestamp with time zone') return 'timestamptz';
  if (k.data_type === 'time without time zone') return 'time';
  return k.data_type;
};

(async () => {
  const out = [];
  out.push('# Struktur Database KK Fishing');
  out.push('');
  out.push(`Database: \`${process.env.DB_NAME}\` — dibuat otomatis oleh \`scripts/describe-db.js\` (setara \`\\d\` di psql).`);
  out.push('');

  for (const tb of URUT) {
    const [kolom] = await sequelize.query(
      `select column_name, data_type, udt_name, is_nullable, column_default
         from information_schema.columns
        where table_schema = 'public' and table_name = '${tb}'
        order by ordinal_position`
    );
    out.push(`## ${tb}`);
    out.push('');
    out.push('| kolom | tipe | null | default |');
    out.push('|---|---|---|---|');
    for (const k of kolom) {
      out.push(`| ${k.column_name} | ${tipeRingkas(k)} | ${k.is_nullable === 'YES' ? 'ya' : 'TIDAK'} | ${k.column_default || '-'} |`);
    }
    out.push('');

    const [cons] = await sequelize.query(
      `select conname, pg_get_constraintdef(oid) as def
         from pg_constraint
        where conrelid = 'public.${tb}'::regclass and contype in ('c', 'u', 'f', 'p')
        order by conname`
    );
    const [idx] = await sequelize.query(
      `select indexname, indexdef from pg_indexes where schemaname = 'public' and tablename = '${tb}' order by indexname`
    );
    out.push('Constraint: ' + (cons.length ? cons.map((c) => `\`${c.conname}\` (${c.def})`).join('; ') : '-'));
    out.push('');
    const partial = idx.filter((i) => /WHERE/i.test(i.indexdef));
    out.push('Index: ' + (idx.length ? idx.map((i) => `\`${i.indexname}\``).join(', ') : '-'));
    if (partial.length) {
      out.push('');
      out.push('Index parsial: ' + partial.map((i) => `\`${i.indexname}\` → ${i.indexdef.replace(/^.*USING /, 'USING ')}`).join('; '));
    }
    out.push('');
  }

  const [enums] = await sequelize.query(
    `select t.typname, string_agg(e.enumlabel, ', ' order by e.enumsortorder) as nilai
       from pg_type t join pg_enum e on e.enumtypid = t.oid
      group by t.typname order by t.typname`
  );
  out.push('## Enum');
  out.push('');
  out.push('| tipe | nilai |');
  out.push('|---|---|');
  for (const e of enums) out.push(`| ${e.typname} | ${e.nilai} |`);
  out.push('');

  const tujuan = path.join(__dirname, '..', 'docs', 'schema-database.md');
  fs.writeFileSync(tujuan, out.join('\n'), 'utf8');
  console.log('Ditulis:', tujuan);
  await sequelize.close();
})().catch(async (err) => {
  console.error('GAGAL:', err.message);
  process.exit(1);
});
