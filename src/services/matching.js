const { Item } = require('../models');

const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'at', 'with', 'my', 'is', 'it', 'to', 'near', 'for', 'has', 'have', 'was']);

const tokens = (s) =>
  new Set(
    String(s || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 1 && !STOP.has(t))
  );

function overlap(a, b) {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared++;
  return shared / Math.min(a.size, b.size);
}

const dayDiff = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;

// Score a candidate against an item (they are always opposite types).
function score(item, cand) {
  let s = 0;
  const reasons = [];
  if (String(item.category_id) === String(cand.category_id)) { s += 3; reasons.push('same category'); }
  if (String(item.location_id) === String(cand.location_id)) { s += 2; reasons.push('same location'); }
  const o = overlap(tokens(`${item.title} ${item.description}`), tokens(`${cand.title} ${cand.description}`));
  if (o > 0) { s += Math.round(o * 5 * 10) / 10; reasons.push(`description overlap ${Math.round(o * 100)}%`); }
  const d = dayDiff(item.event_date, cand.event_date);
  if (d <= 3) { s += 2; reasons.push('dates within 3 days'); }
  else if (d <= 14) { s += 1; reasons.push('dates within 2 weeks'); }
  return { score: Math.round(s * 10) / 10, reasons };
}

const MIN_SCORE = 5;

// Suggest open items of the opposite type, best first.
async function suggestMatches(item, { limit = 5 } = {}) {
  const otherType = item.type === 'lost' ? 'found' : 'lost';
  const cands = await Item.find({ type: otherType, status: 'open', _id: { $ne: item._id } })
    .sort({ created_at: -1 })
    .limit(500)
    .lean();
  return cands
    .map((c) => ({ item: c, ...score(item, c) }))
    .filter((m) => m.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((m) => ({
      item_id: String(m.item._id),
      title: m.item.title,
      type: m.item.type,
      location_id: String(m.item.location_id),
      event_date: m.item.event_date,
      score: m.score,
      reasons: m.reasons,
    }));
}

module.exports = { suggestMatches, score };
