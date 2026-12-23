const app = require('./app');
const config = require('./config');
const { connect, disconnect } = require('./db');
const { seedIfEmpty } = require('./modules/auth/seed');
const { scheduleNightly } = require('./services/disposal');

(async () => {
  await connect();
  await seedIfEmpty();
  const stopDisposal = scheduleNightly();
  const server = app.listen(config.port, () => {
    console.log(`Campus Lost and Found API listening at http://localhost:${config.port}`);
  });
  const shutdown = async () => {
    stopDisposal();
    server.close(async () => {
      await disconnect();
      process.exit(0);
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
})().catch(async (error) => {
  console.error('Server startup failed:', error.message);
  await disconnect().catch(() => {});
  process.exit(1);
});
