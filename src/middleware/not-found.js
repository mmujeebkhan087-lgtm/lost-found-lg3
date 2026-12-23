const { HttpError } = require('../shared/errors');

module.exports = function notFound(req, _res, next) {
  next(new HttpError(404, `No route for ${req.method} ${req.path}`));
};
