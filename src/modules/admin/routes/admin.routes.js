const router = require('express').Router();
const { authenticate, requireRole } = require('../../../middleware/auth');
const { runDisposal, readDisposalList } = require('../../../services/disposal');

// Run the nightly job on demand (admin only).
router.post('/admin/disposal/run', authenticate, requireRole(), async (_req, res) => {
  res.json(await runDisposal());
});

router.get('/admin/disposal-list', authenticate, requireRole(), (_req, res) => {
  const list = readDisposalList();
  res.json({ total: list.length, data: list });
});

module.exports = router;
