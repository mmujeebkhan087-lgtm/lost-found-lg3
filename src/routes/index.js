// Central route registry. Resource implementations remain grouped by domain module.
const auth = require('../modules/auth/routes/auth.routes');
const items = require('../modules/items/routes/items.routes');
const claims = require('../modules/claims/routes/claims.routes');
const handovers = require('../modules/handovers/routes/handovers.routes');
const reports = require('../modules/reports/routes/reports.routes');
const admin = require('../modules/admin/routes/admin.routes');
const lookups = require('../modules/lookups/routes/lookups.routes');
module.exports = { auth, items, claims, handovers, reports, admin, lookups };
