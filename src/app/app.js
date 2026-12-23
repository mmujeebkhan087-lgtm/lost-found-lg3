const express = require('express');
const notFound = require('../middleware/not-found');
const errorHandler = require('../middleware/error.handler');
const requestLogger = require('../middleware/request.logger');

const app = express();
app.use(express.json({ limit: '100kb' }));
app.use(requestLogger);

app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.use(notFound);
app.use(errorHandler);

module.exports = app;
