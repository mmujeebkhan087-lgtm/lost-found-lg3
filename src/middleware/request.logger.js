const fs = require('fs');
const path = require('path');

const logFile = process.env.ERROR_LOG_FILE || path.join(__dirname, '..', '..', 'logs', 'app.log');
fs.mkdirSync(path.dirname(logFile), { recursive: true });

module.exports = function requestLogger(req, res, next) {
  const started = Date.now();
  res.on('finish', () => {
    const line = `${new Date().toISOString()} ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - started}ms\n`;
    fs.appendFile(logFile, line, () => {});
  });
  next();
};
