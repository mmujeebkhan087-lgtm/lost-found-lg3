const fs = require('fs');
const path = require('path');
const { Readable, Transform, Writable } = require('stream');
const { pipeline } = require('stream/promises');
const { Report, Item } = require('../models');
const config = require('../config');

/**
 * Nightly stream over OPEN reports.
 *
 *   Readable  (aggregation cursor: open reports joined to their item + approved claims, one doc at a time)
 *     -> Transform (keep only FOUND, still-open items reported N+ days ago with no approved claim)
 *     -> Writable  (append a line to the disposal list, THEN mark item disposed / report closed)
 *
 * The cursor pulls documents lazily, so memory stays flat however many reports exist.
 */
async function runDisposal({ now = new Date(), days = config.disposalAfterDays, file = config.disposalFile } = {}) {
  const cutoff = new Date(now.getTime() - days * 86400000);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const out = fs.createWriteStream(file, { flags: 'a' });
  const stats = { scanned: 0, disposed: 0, ran_at: now.toISOString(), cutoff: cutoff.toISOString() };

  const cursor = Report.aggregate([
    { $match: { status: 'open' } },
    { $lookup: { from: 'items', localField: 'item_id', foreignField: '_id', as: 'item' } },
    { $unwind: '$item' },
    { $match: { 'item.type': 'found', 'item.status': 'open' } },
    { $lookup: {
        from: 'claims',
        let: { iid: '$item._id' },
        pipeline: [{ $match: { $expr: { $eq: ['$item_id', '$$iid'] }, status: 'approved' } }, { $limit: 1 }],
        as: 'approved',
    } },
    { $sort: { _id: 1 } },
  ]).cursor();

  const filter = new Transform({
    objectMode: true,
    transform(row, _enc, cb) {
      stats.scanned++;
      if (row.created_at <= cutoff && row.approved.length === 0) this.push(row);
      cb();
    },
  });

  const sink = new Writable({
    objectMode: true,
    write(row, _enc, cb) {
      const line = JSON.stringify({
        item_id: String(row.item._id),
        report_id: String(row._id),
        title: row.item.title,
        description: row.item.description,
        category_id: String(row.item.category_id),
        location_id: String(row.item.location_id),
        found_on: row.item.event_date,
        reported_at: row.created_at,
        photo_path: row.item.photo_path,
        added_to_list_at: now.toISOString(),
      }) + '\n';
      // cb fires only after the line is flushed: backpressure, and an item is
      // marked disposed only once it is safely on the disposal list.
      out.write(line, async (err) => {
        if (err) return cb(err);
        try {
          await Item.updateOne({ _id: row.item._id, status: 'open' }, { status: 'disposed' });
          await Report.updateOne({ _id: row._id }, { status: 'closed', closed_at: new Date() });
          stats.disposed++;
          cb();
        } catch (e) {
          cb(e);
        }
      });
    },
  });

  try {
    await pipeline(Readable.from(cursor), filter, sink);
  } finally {
    await new Promise((resolve) => out.end(resolve));
  }
  return stats;
}

function readDisposalList(file = config.disposalFile) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

// Schedule the run for the next occurrence of config.disposalHour, then every 24h.
function scheduleNightly(log = console.log) {
  const next = new Date();
  next.setHours(config.disposalHour, 0, 0, 0);
  if (next <= new Date()) next.setDate(next.getDate() + 1);
  let timer = setTimeout(async function tick() {
    try {
      log('[disposal]', JSON.stringify(await runDisposal()));
    } catch (e) {
      console.error('[disposal] failed', e);
    }
    timer = setTimeout(tick, 24 * 3600 * 1000);
    timer.unref();
  }, next - new Date());
  timer.unref();
  log(`[disposal] next nightly run at ${next.toString()}`);
  return () => clearTimeout(timer);
}

module.exports = { runDisposal, readDisposalList, scheduleNightly };
