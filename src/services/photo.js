const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const config = require('../config');
const { bad } = require('../shared/errors');

fs.mkdirSync(config.uploadDir, { recursive: true });

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };

// Photos are streamed straight to disk under a random name (never the client's filename).
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, config.uploadDir),
  filename: (_req, file, cb) => cb(null, crypto.randomUUID() + EXT[file.mimetype]),
});

const photoUpload = multer({
  storage,
  limits: { fileSize: config.maxPhotoBytes, files: 1 },
  fileFilter: (_req, file, cb) =>
    EXT[file.mimetype] ? cb(null, true) : cb(bad('Photo must be a JPEG, PNG, WebP or GIF image')),
}).single('photo');

// Wrap multer so its errors become clean 400s.
function handlePhoto(req, res, next) {
  photoUpload(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return next(bad(`Photo exceeds ${config.maxPhotoBytes / 1024 / 1024}MB limit`));
    if (err instanceof multer.MulterError) return next(bad(err.message));
    next(err);
  });
}

const photoFullPath = (name) => path.join(config.uploadDir, path.basename(name));

module.exports = { handlePhoto, photoFullPath };
