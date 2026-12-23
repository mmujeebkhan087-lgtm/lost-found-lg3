const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const fs = require('node:fs');
const path = require('node:path');
const { all } = require('../../database/sqlite');
const config = require('../../config');

// Page through old unclaimed found items so the export is not loaded in one query.
async function *oldFoundItems(cutoff) {
  let offset = 0;
  const pageSize = 100;
  while (true) {
    const rows = await all(
      `SELECT i.id,i.title,i.event_date,i.status,l.name AS location,c.name AS category
       FROM items i JOIN locations l ON l.id=i.location_id JOIN categories c ON c.id=i.category_id
       WHERE i.type='found' AND i.status='open' AND i.event_date < ?
       ORDER BY i.event_date ASC LIMIT ? OFFSET ?`, [cutoff, pageSize, offset]
    );
    if (!rows.length) break;
    for (const row of rows) yield row;
    offset += rows.length;
    if (rows.length < pageSize) break;
  }
}
async function exportDisposalList() {
  const cutoffDate = new Date(Date.now() - config.disposalAfterDays * 86400000).toISOString().slice(0,10);
  await fs.promises.mkdir(path.dirname(config.disposalFile), { recursive: true });
  const source = Readable.from(oldFoundItems(cutoffDate), { objectMode: true });
  const transform = new Transform({ objectMode: true, transform(row, _encoding, callback) { callback(null, `${JSON.stringify({ ...row, disposal_candidate: true })}\n`); } });
  const destination = fs.createWriteStream(config.disposalFile, { flags: 'a' });
  await pipeline(source, transform, destination);
  return { success: true, cutoffDate, output: config.disposalFile };
}
module.exports = { exportDisposalList };
