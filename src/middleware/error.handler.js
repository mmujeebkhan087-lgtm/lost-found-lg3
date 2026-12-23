const fs = require('node:fs/promises');
const path = require('node:path');
const { HttpError } = require('../shared/errors');
const logFile = process.env.ERROR_LOG_FILE || path.join(__dirname, '..', '..', 'logs', 'app.log');

module.exports = async function errorHandler(err, _req, res, _next) {
  let status = 500;
  let message = 'Internal server error';
  let details;
  if (err.type === 'entity.parse.failed') { status = 400; message = 'Invalid JSON body'; }
  else if (err instanceof HttpError) { status = err.status; message = err.message; details = err.details; }
  else if (err.name === 'ValidationError' || err.name === 'CastError') { status = 400; message = err.message; }
  else if (err.code === 11000) { status = 409; message = 'A record with this value already exists'; }
  else if (err.code === 'SQLITE_CONSTRAINT_UNIQUE' || err.code === 'SQLITE_CONSTRAINT') { status = 409; message = 'Duplicate value: that record already exists'; }
  else if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') { status = 400; message = 'A related record does not exist'; }
  if (status >= 500) {
    try { await fs.mkdir(path.dirname(logFile), { recursive: true }); await fs.appendFile(logFile, `${new Date().toISOString()} ${err.stack || err.message}\n`); }
    catch (logError) { console.error('Could not write error log:', logError.message); }
    console.error(err);
  }
  const body = { success: false, message, ...(details !== undefined ? { details } : {}) };
  if (!res.headersSent) res.status(status).json(body);
};
