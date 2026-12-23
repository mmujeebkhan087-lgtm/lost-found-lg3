const mongoose = require('mongoose');
const { notFound } = require('./errors');

const isOid = (v) => typeof v === 'string' && /^[0-9a-fA-F]{24}$/.test(v);

// Route params: a malformed id can never match anything, so it is a 404.
function paramId(v, label = 'Resource') {
  if (!isOid(v)) throw notFound(`${label} not found`);
  return new mongoose.Types.ObjectId(v);
}

const same = (a, b) => String(a) === String(b);
const uniq = (arr) => [...new Set(arr.filter(Boolean).map(String))];
const byId = (docs) => new Map(docs.map((d) => [String(d._id), d]));

module.exports = { isOid, paramId, same, uniq, byId };
