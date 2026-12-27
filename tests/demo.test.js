// The filter and the made-up data of the infi9 demo. Run with: node --test tests/demo.test.js
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const file = join(__dirname, '../site/js/demo.js');
const { matcher, PROJECTS } = vm.runInThisContext(`${readFileSync(file, 'utf8')}\nDEMO`);

test('the filter is a regular expression in any case', () => {
  assert.ok(matcher('')('anything'));
  assert.ok(matcher('data')('DATABASE_PASSWORD'));
  assert.ok(matcher('^data.*word$')('DATABASE_PASSWORD'));
  assert.ok(!matcher('^password')('DATABASE_PASSWORD'));
});

test('an exclamation mark turns the filter around', () => {
  assert.ok(!matcher('!data')('DATABASE_PASSWORD'));
  assert.ok(matcher('!data')('LOGIN_KEY'));
  assert.ok(matcher('!')('LOGIN_KEY'));
});

test('what is not a regular expression is looked for as it is', () => {
  assert.ok(matcher('[')('a [ b'));
  assert.ok(!matcher('[')('a b'));
});

test('a filter cannot freeze the page', () => {
  const text = `${'a'.repeat(200)}!`;
  for (const filter of ['(a+)+$', '(a|a)*$', '(a|aa)+$', '(a*)*$', '(a+){9}$', 'a*a*a*a*a*a*a*$', '.*.*.*.*.*x']) {
    const start = performance.now();
    matcher(filter)(text);
    assert.ok(performance.now() - start < 200, filter);
  }
});

test('the data is obviously made up', () => {
  for (const project of PROJECTS) {
    assert.match(project.name, /^demo-/);
    for (const { name, value } of project.secrets) assert.match(value, /fake|not-a-real/i, name);
    assert.equal(new Set(project.secrets.map(s => s.name)).size, project.secrets.length);
  }
});
