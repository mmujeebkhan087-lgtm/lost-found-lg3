const mongoose = require('mongoose');
const { bad } = require('./errors');
const { isOid } = require('./utils');

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

function str(body, key, { required = true, max = 500 } = {}) {
  const v = body[key];
  if (v === undefined || v === null || v === '') {
    if (required) throw bad(`'${key}' is required`);
    return undefined;
  }
  if (typeof v !== 'string') throw bad(`'${key}' must be a string`);
  const t = v.trim();
  if (!t && required) throw bad(`'${key}' is required`);
  if (t.length > max) throw bad(`'${key}' must be at most ${max} characters`);
  return t;
}

function int(body, key, { required = true } = {}) {
  const v = body[key];
  if (v === undefined || v === null || v === '') {
    if (required) throw bad(`'${key}' is required`);
    return undefined;
  }
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw bad(`'${key}' must be a positive integer`);
  return n;
}

function date(body, key, { required = true } = {}) {
  const v = body[key];
  if (v === undefined || v === '') {
    if (required) throw bad(`'${key}' is required (YYYY-MM-DD)`);
    return undefined;
  }
  if (!isDate(v)) throw bad(`'${key}' must be a date in YYYY-MM-DD format`);
  return v;
}

function oneOf(body, key, values, { required = true } = {}) {
  const v = body[key];
  if (v === undefined || v === '') {
    if (required) throw bad(`'${key}' is required (one of: ${values.join(', ')})`);
    return undefined;
  }
  if (!values.includes(v)) throw bad(`'${key}' must be one of: ${values.join(', ')}`);
  return v;
}

// MongoDB ObjectId (24 hex chars) from a body/query field.
function oid(body, key, { required = true } = {}) {
  const v = body[key];
  if (v === undefined || v === null || v === '') {
    if (required) throw bad(`'${key}' is required`);
    return undefined;
  }
  if (!isOid(v)) throw bad(`'${key}' must be a valid id`);
  return new mongoose.Types.ObjectId(v);
}

module.exports = { str, int, date, oneOf, isDate, oid };
