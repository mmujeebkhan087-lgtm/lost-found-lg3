// categories and locations share the same shape: read by anyone logged in, managed by admin.
const express = require('express');
const { Category, Location, Item, CI } = require('../../../models');
const { authenticate, requireRole } = require('../../../middleware/auth');
const { str } = require('../../../shared/validate');
const { notFound, conflict } = require('../../../shared/errors');
const { paramId } = require('../../../shared/utils');

function lookupRouter(path, Model, label, usedBy) {
  const router = express.Router();
  const find = async (id) => {
    const row = await Model.findById(paramId(id, label));
    if (!row) throw notFound(`${label} not found`);
    return row;
  };
  const dupe = (name, exceptId) =>
    Model.exists({ name, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).collation(CI);

  router.get(`/${path}`, authenticate, async (_req, res) => {
    res.json(await Model.find().sort({ name: 1 }).collation(CI));
  });
  router.get(`/${path}/:id`, authenticate, async (req, res) => res.json(await find(req.params.id)));

  router.post(`/${path}`, authenticate, requireRole(), async (req, res) => {
    const name = str(req.body || {}, 'name', { max: 100 });
    if (await dupe(name)) throw conflict(`${label} '${name}' already exists`);
    res.status(201).json(await Model.create({ name }));
  });

  router.put(`/${path}/:id`, authenticate, requireRole(), async (req, res) => {
    const row = await find(req.params.id);
    const name = str(req.body || {}, 'name', { max: 100 });
    if (await dupe(name, row._id)) throw conflict(`${label} '${name}' already exists`);
    row.name = name;
    res.json(await row.save());
  });

  router.delete(`/${path}/:id`, authenticate, requireRole(), async (req, res) => {
    const row = await find(req.params.id);
    const inUse = await Item.countDocuments({ [usedBy]: row._id });
    if (inUse) throw conflict(`${label} is used by ${inUse} item(s) and cannot be deleted`);
    await row.deleteOne();
    res.status(204).end();
  });

  return router;
}

module.exports = {
  categories: lookupRouter('categories', Category, 'Category', 'category_id'),
  locations: lookupRouter('locations', Location, 'Location', 'location_id'),
};
