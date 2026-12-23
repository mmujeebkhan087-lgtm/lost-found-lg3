const express = require('express');
const { authenticate, allow } = require('../middleware/auth');
const { createController, definitions } = require('../controllers/resource.controller');
const router = express.Router();
for (const [resource, def] of Object.entries(definitions)) {
  const c=createController(resource); const base=`/${resource}`;
  router.route(base).all(authenticate, allow(...def.roles)).get(c.list).post(c.create);
  router.route(`${base}/:id`).all(authenticate, allow(...def.roles)).get(c.read).put(c.update).delete(c.remove);
}
module.exports=router;
