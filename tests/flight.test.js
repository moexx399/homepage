// The distances in the golf game. Run with: node --test tests/flight.test.js
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const file = join(__dirname, '../site/js/flight.js');
const FLIGHT = vm.runInThisContext(`${readFileSync(file, 'utf8')}\nFLIGHT`);
const { pull, shot, MIN_POWER, MAX_AIM } = FLIGHT;
const near = (value, wanted) => assert.ok(Math.abs(value - wanted) < 1e-9, `${value} is not ${wanted}`);

test('full power goes 250 to 300 yards', () => {
  const { total, carry } = shot(1);
  assert.ok(total >= 250 && total <= 300, `${total}`);
  assert.ok(carry < total && carry > total * .8, `${carry} of ${total}`);
});

test('more power always goes farther', () => {
  let before = 0;
  for (let percent = MIN_POWER * 100; percent <= 100; percent++) {
    const { total } = shot(percent / 100);
    assert.ok(total > before, `${percent}%: ${total} after ${before}`);
    before = total;
  }
});

test('the weakest shot is short but moves', () => {
  const { total } = shot(MIN_POWER);
  assert.ok(total > 5 && total < 40, `${total}`);
});

test('the same input gives the same shot', () => assert.deepEqual(shot(.63), shot(.63)));

test('power outside 0 to 1 is limited', () => {
  assert.deepEqual(shot(7), shot(1));
  assert.deepEqual(shot(-7), shot(0));
});

test('the ball flies, lands, and ends on the ground without going back', () => {
  for (const power of [MIN_POWER, .5, 1]) {
    const { path, total } = shot(power);
    assert.deepEqual(path[0], [0, 0]);
    assert.deepEqual(path.at(-1), [total, 0]);
    assert.ok(Math.max(...path.map(p => p[1])) > 0);
    path.forEach(([x, y], i) => assert.ok(y >= 0 && (!i || x >= path[i - 1][0])));
    assert.ok(path.length * FLIGHT.STEP < 15);
  }
});

test('pulling straight back sets the power', () => {
  near(pull(0, 50, 100).power, .5);
  near(pull(0, 50, 100).aim, 0);
  near(pull(0, 900, 100).power, 1);
});

test('the ball goes the opposite way of the pull', () => {
  near(pull(-10, 100, 200).aim, Math.atan(.1) * 180 / Math.PI);
  assert.ok(pull(10, 100, 200).aim < 0);
  near(pull(-10, 100, 200).power, pull(10, 100, 200).power);
  near(pull(-500, 100, 200).aim, MAX_AIM);
});

test('no pull, or one toward the range, has no power', () => {
  near(pull(0, 0, 100).power, 0);
  near(pull(0, -80, 100).power, 0);
  near(pull(30, -80, 100).power, 0);
});
