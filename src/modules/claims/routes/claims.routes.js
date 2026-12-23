const router = require('express').Router();
const { Item, Claim, User } = require('../../../models');
const { authenticate, requireRole, isStaff } = require('../../../middleware/auth');
const { str, oid, oneOf } = require('../../../shared/validate');
const { bad, notFound, conflict } = require('../../../shared/errors');
const { paramId, same, uniq, byId } = require('../../../shared/utils');

async function decorateClaims(docs) {
  // Mongoose populate demonstrates the Claim -> User and Claim -> Item references.
  const populated = await Claim.populate(docs, [
    { path: 'claimant_id', select: 'name' },
    { path: 'item_id', select: 'title' },
  ]);
  return populated.map((d) => {
    const claimantId = d.claimant_id?._id ? String(d.claimant_id._id) : String(d.claimant_id);
    const itemId = d.item_id?._id ? String(d.item_id._id) : String(d.item_id);
    return {
      ...d.toJSON(),
      claimant_id: claimantId,
      item_id: itemId,
      claimant: d.claimant_id?.name,
      item_title: d.item_id?.title,
    };
  });
}

async function getClaim(id, user) {
  const c = await Claim.findById(paramId(id, 'Claim'));
  if (!c || (!isStaff(user) && !same(c.claimant_id, user.id))) throw notFound('Claim not found');
  return c;
}

// A student claims a FOUND item, optionally linking their own LOST report.
router.post('/claims', authenticate, async (req, res) => {
  const b = req.body || {};
  const item_id = oid(b, 'item_id');
  const lost_item_id = oid(b, 'lost_item_id', { required: false }) ?? null;
  const message = str(b, 'message', { required: false, max: 1000 }) ?? '';

  const item = await Item.findById(item_id);
  if (!item || item.type !== 'found') throw notFound('Found item not found');
  if (item.status !== 'open') throw conflict(`Item is ${item.status} and can no longer be claimed`);
  if (lost_item_id) {
    const lost = await Item.findById(lost_item_id);
    if (!lost || lost.type !== 'lost' || (!same(lost.created_by, req.user.id) && !isStaff(req.user)))
      throw bad("'lost_item_id' must be one of your own lost reports");
  }
  if (await Claim.exists({ item_id, claimant_id: req.user.id, status: { $in: ['pending', 'approved'] } }))
    throw conflict('You already have an active claim on this item');

  const claim = await Claim.create({ item_id, claimant_id: req.user.id, lost_item_id, message });
  res.status(201).json((await decorateClaims([claim]))[0]);
});

router.get('/claims', authenticate, async (req, res) => {
  const q = req.query;
  const filter = {};
  if (!isStaff(req.user)) filter.claimant_id = req.user.id;
  if (q.status !== undefined) filter.status = oneOf(q, 'status', ['pending', 'approved', 'rejected']);
  if (q.item_id !== undefined) filter.item_id = oid(q, 'item_id');
  res.json(await decorateClaims(await Claim.find(filter).sort({ _id: -1 })));
});

router.get('/claims/:id', authenticate, async (req, res) =>
  res.json((await decorateClaims([await getClaim(req.params.id, req.user)]))[0]));

// Security desk approves or rejects. Approving reserves the item and auto-rejects rival pending claims.
// Written as atomic conditional updates (no transactions), so it also works on a standalone mongod.
router.post('/claims/:id/decision', authenticate, requireRole('security'), async (req, res) => {
  const claim = await getClaim(req.params.id, req.user);
  const decision = oneOf(req.body || {}, 'decision', ['approved', 'rejected']);
  const now = new Date();

  const decided = await Claim.findOneAndUpdate(
    { _id: claim._id, status: 'pending' },
    { status: decision, decided_by: req.user.id, decided_at: now },
    { new: true }
  );
  if (!decided) throw conflict(`Claim is already ${claim.status}`);

  if (decision === 'approved') {
    const reserved = await Item.findOneAndUpdate({ _id: claim.item_id, status: 'open' }, { status: 'claimed' });
    if (!reserved) {
      await Claim.updateOne({ _id: claim._id }, { status: 'pending', decided_by: null, decided_at: null }); // undo
      throw conflict('Item is no longer open; it cannot be approved for this claim');
    }
    await Claim.updateMany(
      { item_id: claim.item_id, status: 'pending', _id: { $ne: claim._id } },
      { status: 'rejected', decided_by: req.user.id, decided_at: now }
    );
  }
  res.json((await decorateClaims([decided]))[0]);
});

module.exports = router;
