const test = require('node:test');
const assert = require('node:assert/strict');
const { connect, close, run, get } = require('../src/database/sqlite');

test('SQLite creates constrained tables and enables foreign keys', async () => {
  await connect(':memory:');

  try {
    assert.equal((await get('PRAGMA foreign_keys')).foreign_keys, 1);
    await run(
      'INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)',
      ['111111111111111111111111', 'Asha', 'asha@campus.edu', 'hash', 'student']
    );
    await run('INSERT INTO categories (id, name) VALUES (?, ?)', ['222222222222222222222222', 'Electronics']);
    await run('INSERT INTO locations (id, name) VALUES (?, ?)', ['333333333333333333333333', 'Library']);
    await run(
      'INSERT INTO items (id, type, title, category_id, location_id, event_date, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ['444444444444444444444444', 'lost', 'Phone', '222222222222222222222222', '333333333333333333333333', '2026-12-20', '111111111111111111111111']
    );
    await run(
      'INSERT INTO reports (id, item_id, reporter_id) VALUES (?, ?, ?)',
      ['555555555555555555555555', '444444444444444444444444', '111111111111111111111111']
    );
    const report = await get(
      'SELECT i.title, c.name AS category, l.name AS location FROM reports r JOIN items i ON i.id = r.item_id JOIN categories c ON c.id = i.category_id JOIN locations l ON l.id = i.location_id WHERE r.id = ?',
      ['555555555555555555555555']
    );
    assert.deepEqual(report, { title: 'Phone', category: 'Electronics', location: 'Library' });

    await assert.rejects(
      run(
        'INSERT INTO items (id, type, title, category_id, location_id, event_date, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ['aaaaaaaaaaaaaaaaaaaaaaaa', 'lost', 'Phone', 'bbbbbbbbbbbbbbbbbbbbbbbb', 'cccccccccccccccccccccccc', '2026-12-20', 'dddddddddddddddddddddddd']
      ),
      (error) => error.message.includes('FOREIGN KEY constraint failed')
    );
    await assert.rejects(
      run('INSERT INTO categories (id, name) VALUES (?, ?)', ['not-an-object-id', 'Books']),
      (error) => error.message.includes('CHECK constraint failed')
    );
  } finally {
    await close();
  }
});
