const router = require('express').Router();
const fs = require('fs');
const { Item, Category, Location, CI } = require('../../../models');
const { authenticate, isStaff } = require('../../../middleware/auth');
const { str, int, oid, date, oneOf } = require('../../../shared/validate');
const { bad, notFound, forbidden, conflict } = require('../../../shared/errors');
const { suggestMatches } = require('../../../services/matching');
const { handlePhoto, photoFullPath } = require('../../../services/photo');
const { paramId, same, uniq, byId } = require('../../../shared/utils');

// Attach category / location names and a photo URL to item documents.
async function decorateItems(docs) {
  const [cats, locs] = await Promise.all([
    Category.find({ _id: { $in: uniq(docs.map((d) => d.category_id)) } }),
    Location.find({ _id: { $in: uniq(docs.map((d) => d.location_id)) } }),
  ]);
  const cm = byId(cats);
  const lm = byId(locs);
  return docs.map((d) => {
    const { photo_path, ...rest } = d.toJSON();
    return {
      ...rest,
      category: cm.get(String(d.category_id))?.name ?? null,
      location: lm.get(String(d.location_id))?.name ?? null,
      has_photo: Boolean(photo_path),
      photo_url: photo_path ? `/items/${d.id}/photo` : null,
    };
  });
}
const present = async (doc) => (await decorateItems([doc]))[0];

const likeEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Students see every FOUND item plus their own LOST items; staff see everything.
const visibleTo = (user, item) => isStaff(user) || item.type === 'found' || same(item.created_by, user.id);

async function getItem(id, user) {
  const item = await Item.findById(paramId(id, 'Item'));
  if (!item || !visibleTo(user, item)) throw notFound('Item not found');
  return item;
}

const SORTS = { date: 'event_date', created: 'created_at', title: 'title' };

/**
 * GET /items
 *   q          words searched in title + description (all words must match)
 *   category   category id          location   location id
 *   type       lost | found
 *   status     open | claimed | returned | disposed | all   (default: not disposed)
 *   from, to   event date range, inclusive (YYYY-MM-DD)
 *   sort       date | created | title   (default date)     order  asc | desc (default desc)
 *   page, limit  (default 1, 20; max limit 100)
 */
router.get('/items', authenticate, async (req, res) => {
  const q = req.query;
  const and = [];

  if (!isStaff(req.user)) and.push({ $or: [{ type: 'found' }, { created_by: req.user.id }] });
  if (q.q) {
    const words = String(q.q).trim().split(/\s+/).filter(Boolean).slice(0, 10);
    for (const w of words) {
      const rx = new RegExp(likeEscape(w), 'i');
      and.push({ $or: [{ title: rx }, { description: rx }] });
    }
  }
  if (q.category !== undefined) and.push({ category_id: oid(q, 'category') });
  if (q.location !== undefined) and.push({ location_id: oid(q, 'location') });
  if (q.type !== undefined) and.push({ type: oneOf(q, 'type', ['lost', 'found']) });
  if (q.status === undefined) and.push({ status: { $ne: 'disposed' } });
  else if (q.status !== 'all') and.push({ status: oneOf(q, 'status', ['open', 'claimed', 'returned', 'disposed']) });
  const from = date(q, 'from', { required: false });
  const to = date(q, 'to', { required: false });
  if (from && to && from > to) throw bad("'from' must not be after 'to'");
  if (from) and.push({ event_date: { $gte: from } });
  if (to) and.push({ event_date: { $lte: to } });

  const sortKey = q.sort === undefined ? 'date' : oneOf(q, 'sort', Object.keys(SORTS));
  const dir = (q.order === undefined ? 'desc' : oneOf(q, 'order', ['asc', 'desc'])) === 'asc' ? 1 : -1;
  const page = q.page === undefined ? 1 : int(q, 'page');
  const limit = Math.min(q.limit === undefined ? 20 : int(q, 'limit'), 100);

  const filter = and.length ? { $and: and } : {};
  const [total, rows] = await Promise.all([
    Item.countDocuments(filter),
    Item.find(filter)
      .sort({ [SORTS[sortKey]]: dir, _id: dir })
      .collation(CI)
      .skip((page - 1) * limit)
      .limit(limit),
  ]);
  res.json({ data: await decorateItems(rows), page, limit, total, pages: Math.ceil(total / limit) });
});

router.get('/items/:id', authenticate, async (req, res) => res.json(await present(await getItem(req.params.id, req.user))));

// Suggested matches: opposite-type open items, scored by category, location, wording, date.
router.get('/items/:id/matches', authenticate, async (req, res) => {
  const item = await getItem(req.params.id, req.user);
  if (item.status !== 'open') throw conflict('Only open items have match suggestions');
  let matches = await suggestMatches(item);
  // Students must not learn about other people's lost reports.
  if (!isStaff(req.user)) matches = matches.filter((m) => m.type === 'found');
  res.json({ item_id: item.id, matches });
});

// Edit details while the item is still open (owner or staff).
router.patch('/items/:id', authenticate, async (req, res) => {
  const item = await getItem(req.params.id, req.user);
  if (!isStaff(req.user) && !same(item.created_by, req.user.id)) throw forbidden();
  if (item.status !== 'open') throw conflict('Only open items can be edited');
  const b = req.body || {};
  if (b.title !== undefined) item.title = str(b, 'title', { max: 150 });
  if (b.description !== undefined) item.description = str(b, 'description', { required: false, max: 2000 }) ?? '';
  if (b.event_date !== undefined) item.event_date = date(b, 'event_date');
  if (b.category_id !== undefined) {
    item.category_id = oid(b, 'category_id');
    if (!(await Category.exists({ _id: item.category_id }))) throw bad('Unknown category_id');
  }
  if (b.location_id !== undefined) {
    item.location_id = oid(b, 'location_id');
    if (!(await Location.exists({ _id: item.location_id }))) throw bad('Unknown location_id');
  }
  await item.save();
  res.json(await present(item));
});

// Upload / replace the item photo (multipart field "photo"), saved to disk.
router.post('/items/:id/photo', authenticate, async (req, _res, next) => {
  try {
    const item = await getItem(req.params.id, req.user);
    if (!isStaff(req.user) && !same(item.created_by, req.user.id)) throw forbidden();
    if (item.status === 'disposed') throw conflict('Item has been disposed');
    req.item = item;
    next();
  } catch (e) { next(e); }
}, handlePhoto, async (req, res) => {
  if (!req.file) throw bad("Attach an image in the 'photo' form field");
  const old = req.item.photo_path;
  req.item.photo_path = req.file.filename;
  await req.item.save();
  if (old) fs.rm(photoFullPath(old), { force: true }, () => {});
  res.status(201).json(await present(req.item));
});

router.get('/items/:id/photo', authenticate, async (req, res) => {
  const item = await getItem(req.params.id, req.user);
  if (!item.photo_path || !fs.existsSync(photoFullPath(item.photo_path))) throw notFound('This item has no photo');
  res.sendFile(photoFullPath(item.photo_path));
});

module.exports = router;
module.exports.decorateItems = decorateItems;
module.exports.present = present;
