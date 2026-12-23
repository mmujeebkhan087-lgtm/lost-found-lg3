const path = require('path');

module.exports = {
  port: Number(process.env.PORT || 3000),
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: '8h',
  sqliteFile: process.env.SQLITE_FILE || path.join(__dirname, '..', '..', 'data', 'campus_lost_found.sqlite'),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/campus_lost_found',
  uploadDir: process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads'),
  disposalFile: process.env.DISPOSAL_FILE || path.join(__dirname, '..', '..', 'data', 'disposal-list.ndjson'),
  disposalAfterDays: Number(process.env.DISPOSAL_AFTER_DAYS || 30),
  disposalHour: Number(process.env.DISPOSAL_HOUR || 2),
  maxPhotoBytes: 5 * 1024 * 1024,
};
