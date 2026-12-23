const router = require('express').Router();
const { Claim, Handover, Item, Report, User } = require('../../../models');
const { authenticate, requireRole, isStaff } = require('../../../middleware/auth');
const { str, oid } = require('../../../shared/validate');
const { notFound, conflict } = require('../../../shared/errors');
const { paramId, same, uniq, byId } = require('../../../shared/utils');

async function decorateHandovers(docs) {
  const claims = await Claim.find({ _id: { $in: uniq(docs.map((d) => d.claim_id)) } });
  const cm = byId(claims);
  const [users, items] = await Promise.all([
    User.find({ _id: { $in: uniq([...claims.map((c) => c.claimant_id), ...docs.map((d) => d.confirmed_by)]) } }),
    Item.find({ _id: { $in: uniq(claims.map((c) => c.item_id)) } }),
  ]);
  const um = byId(users);
  const im = byId(items);
  return docs.map((d) => {
    const c = cm.get(String(d.claim_id));
    return {
      ...d.toJSON(),
      item_id: c && String(c.item_id),
      claimant_id: c && String(c.claimant_id),
      claimant: c && um.get(String(c.claimant_id))?.name,
      item_title: c && im.get(String(c.item_id))?.title,
      confirmed_by_name: um.get(String(d.confirmed_by))?.name,
    };
  });
}

// Security desk confirms the physical handover of an approved claim.
router.post('/handovers', authenticate, requireRole('security'), async (req, res) => {
  const claim_id = oid(req.body || {}, 'claim_id');
  const notes = str(req.body || {}, 'notes', { required: false, max: 1000 }) ?? '';
  const claim = await Claim.findById(claim_id);
  if (!claim) throw notFound('Claim not found');
  if (claim.status !== 'approved') throw conflict(`Claim is ${claim.status}; only approved claims can be handed over`);

  // The unique index on claim_id makes a second handover fail with a 409.
  const handover = await Handover.create({ claim_id, confirmed_by: req.user.id, notes });

  // Found item: returned, its report closed. Claimant's linked lost report: returned and closed too.
  const ids = [claim.item_id, claim.lost_item_id].filter(Boolean);
  await Item.updateMany({ _id: { $in: ids } }, { status: 'returned' });
  await Report.updateMany({ item_id: { $in: ids }, status: 'open' }, { status: 'closed', closed_at: new Date() });

  res.status(201).json((await decorateHandovers([handover]))[0]);
});

router.get('/handovers', authenticate, async (req, res) => {
  let docs = await Handover.find().sort({ _id: -1 });
  let out = await decorateHandovers(docs);
  if (!isStaff(req.user)) out = out.filter((h) => same(h.claimant_id, req.user.id));
  res.json(out);
});

router.get('/handovers/:id', authenticate, async (req, res) => {
  const h = await Handover.findById(paramId(req.params.id, 'Handover'));
  const out = h && (await decorateHandovers([h]))[0];
  if (!out || (!isStaff(req.user) && !same(out.claimant_id, req.user.id))) throw notFound('Handover not found');
  res.json(out);
});

module.exports = router;
