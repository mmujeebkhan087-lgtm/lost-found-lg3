const router = require('express').Router();
const { Item, Report, Category, Location, User } = require('../../../models');
const { authenticate, isStaff } = require('../../../middleware/auth');
const { str, oid, date, oneOf } = require('../../../shared/validate');
const { bad, notFound, forbidden, conflict } = require('../../../shared/errors');
const { suggestMatches } = require('../../../services/matching');
const { present } = require('../../items/routes/items.routes');
const { paramId, same, uniq, byId } = require('../../../shared/utils');

// Report JSON + the item's type/title and the reporter's name.
async function decorateReports(docs) {
  const [items, users] = await Promise.all([
    Item.find({ _id: { $in: uniq(docs.map((d) => d.item_id)) } }),
    User.find({ _id: { $in: uniq(docs.map((d) => d.reporter_id)) } }),
  ]);
  const im = byId(items);
  const um = byId(users);
  return docs.map((d) => ({
    ...d.toJSON(),
    type: im.get(String(d.item_id))?.type,
    title: im.get(String(d.item_id))?.title,
    reporter: um.get(String(d.reporter_id))?.name,
  }));
}

async function getReport(id, user) {
  const r = await Report.findById(paramId(id, 'Report'));
  if (!r || (!isStaff(user) && !same(r.reporter_id, user.id))) throw notFound('Report not found');
  return r;
}

// Create a report: this creates the item and its report together, then suggests matches.
router.post('/reports', authenticate, async (req, res) => {
  const b = req.body || {};
  const type = oneOf(b, 'type', ['lost', 'found']);
  const title = str(b, 'title', { max: 150 });
  const description = str(b, 'description', { required: false, max: 2000 }) ?? '';
  const category_id = oid(b, 'category_id');
  const location_id = oid(b, 'location_id');
  const event_date = date(b, 'event_date');
  if (event_date > new Date().toISOString().slice(0, 10)) throw bad("'event_date' cannot be in the future");
  if (!(await Category.exists({ _id: category_id }))) throw bad('Unknown category_id');
  if (!(await Location.exists({ _id: location_id }))) throw bad('Unknown location_id');

  const item = await Item.create({ type, title, description, category_id, location_id, event_date, created_by: req.user.id });
  let report;
  try {
    report = await Report.create({ item_id: item._id, reporter_id: req.user.id });
  } catch (e) {
    await Item.deleteOne({ _id: item._id }); // no orphan item if the report failed
    throw e;
  }

  let suggested_matches = await suggestMatches(item);
  if (!isStaff(req.user)) suggested_matches = suggested_matches.filter((m) => m.type === 'found');
  res.status(201).json({
    report: (await decorateReports([report]))[0],
    item: await present(item),
    suggested_matches,
  });
});

// Students: their own reports. Staff: all, with optional ?reporter=ID.
router.get('/reports', authenticate, async (req, res) => {
  const q = req.query;
  const filter = {};
  if (!isStaff(req.user)) filter.reporter_id = req.user.id;
  else if (q.reporter !== undefined) filter.reporter_id = oid(q, 'reporter');
  if (q.status !== undefined) filter.status = oneOf(q, 'status', ['open', 'closed']);
  let reports = await Report.find(filter).sort({ _id: -1 });
  let out = await decorateReports(reports);
  if (q.type !== undefined) { const t = oneOf(q, 'type', ['lost', 'found']); out = out.filter((r) => r.type === t); }
  res.json(out);
});

router.get('/reports/:id', authenticate, async (req, res) =>
  res.json((await decorateReports([await getReport(req.params.id, req.user)]))[0]));

// Close a report (e.g. student found their item themselves). Owner or staff.
router.post('/reports/:id/close', authenticate, async (req, res) => {
  const r = await getReport(req.params.id, req.user);
  if (!isStaff(req.user) && !same(r.reporter_id, req.user.id)) throw forbidden();
  const closed = await Report.findOneAndUpdate({ _id: r._id, status: 'open' }, { status: 'closed', closed_at: new Date() }, { new: true });
  if (!closed) throw conflict('Report is already closed');
  res.json((await decorateReports([closed]))[0]);
});

module.exports = router;
