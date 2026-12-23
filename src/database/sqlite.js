const fs = require('fs/promises');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const config = require('../config');

let connection;

function execute(db, sql) {
  return new Promise((resolve, reject) => {
    db.exec(sql, (error) => (error ? reject(error) : resolve()));
  });
}

function getConnection() {
  if (!connection) throw new Error('SQLite is not connected');
  return connection;
}

async function connect(filename = config.sqliteFile) {
  if (connection) return connection;
  if (filename !== ':memory:') await fs.mkdir(path.dirname(path.resolve(filename)), { recursive: true });

  const db = await new Promise((resolve, reject) => {
    const opened = new sqlite3.Database(filename, (error) => {
      if (error) reject(error);
      else resolve(opened);
    });
  });

  try {
    await execute(db, 'PRAGMA foreign_keys = ON;');
    const schema = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
    await execute(db, schema);
    connection = db;
    return connection;
  } catch (error) {
    await new Promise((resolve) => db.close(() => resolve()));
    throw error;
  }
}

function run(sql, params = []) {
  const db = getConnection();
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (error) {
      if (error) reject(error);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    getConnection().get(sql, params, (error, row) => (error ? reject(error) : resolve(row)));
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    getConnection().all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows)));
  });
}

function close() {
  if (!connection) return Promise.resolve();
  const db = connection;
  return new Promise((resolve, reject) => {
    db.close((error) => {
      if (error) reject(error);
      else {
        connection = undefined;
        resolve();
      }
    });
  });
}

module.exports = { connect, close, run, get, all };
