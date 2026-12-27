/*
 * How far the ball goes in the golf game. Only arithmetic, no page and no
 * randomness: the same input always gives the same shot. The numbers are made
 * up to feel right in a game. They aren't launch monitor data.
 *
 * FLIGHT.pull(dx, dy, full)  a drag in pixels, as { power, aim }. `full` is the
 *                            length of a full pull
 * FLIGHT.shot(power)         { path, carry, total }, in yards. path has one
 *                            [distance, height] for every FLIGHT.STEP seconds
 */
const FLIGHT = (() => {
  const STEP = 1 / 60, MIN_POWER = .1, MAX_AIM = 25; // a pull below MIN_POWER doesn't count
  const GRAVITY = 10.7, DRAG = .004, LIFT = .0024; // yards and seconds

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  // Like a slingshot: pull back and left, and the ball goes right. Aim is in degrees.
  function pull(dx, dy, full) {
    const aim = clamp(Math.atan2(-dx, dy) * 180 / Math.PI, -MAX_AIM, MAX_AIM), a = aim * Math.PI / 180;
    return { power: clamp((dy * Math.cos(a) - dx * Math.sin(a)) / full, 0, 1), aim };
  }

  function shot(power) {
    const speed = 10 + 70 * clamp(power, 0, 1), launch = 14 * Math.PI / 180;
    let x = 0, y = 0, vx = speed * Math.cos(launch), vy = speed * Math.sin(launch), carry = 0;
    const path = [[0, 0]];
    // In the air, then a few smaller bounces.
    while (vy > 0) {
      do {
        const v = Math.hypot(vx, vy);
        const ax = -DRAG * v * vx - LIFT * v * vy, ay = LIFT * v * vx - DRAG * v * vy - GRAVITY;
        vx += ax * STEP;
        vy += ay * STEP;
        x += vx * STEP;
        y = Math.max(0, y + vy * STEP);
        path.push([x, y]);
      } while (y > 0);
      carry ||= x;
      vx *= .55;
      vy = vy < -3 ? vy * -.35 : 0;
    }
    // Rolling to a stop.
    while (vx > 0) {
      vx -= 9 * STEP;
      x += Math.max(0, vx) * STEP;
      path.push([x, 0]);
    }
    return { path, carry, total: x };
  }

  return { STEP, MIN_POWER, MAX_AIM, clamp, pull, shot };
})();
