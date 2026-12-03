type Point = readonly [number, number];

export type RailChaseSample = {
  position: Point;
  forward: Point;
  speed: number;
  yawRate: number;
  trainSpeed: number;
  roof: readonly Point[];
  trainRear: Point;
};

// Round the Unity platform, then cross onto the right shoulder past the scrapyard's raised edge.
const smoke3RailRoute: readonly Point[] = [
  [1778.6, -1939.9], [1781, -1944], [1792, -1945], [1799, -1953], [1810, -1958.5],
  [2158, -1958.5], [2169, -1957.8], [2174, -1954], [2176, -1948], [2181, -1941],
  [2187, -1937], [2191, -1930], [2197, -1921], [2200, -1914], [2202, -1907],
  [2202.8, -1860], [2202.8, -1756], [2203.4, -1718], [2205, -1698], [2210, -1674],
  [2215, -1658], [2218, -1642], [2220, -1634], [2228, -1627], [2236, -1607],
];

function project([x, y]: Point) {
  let segment = 0, progress = 0, closest = Infinity, at = 0, distanceAlong = 0;
  for (let i = 0; i < smoke3RailRoute.length - 1; i++) {
    const [ax, ay] = smoke3RailRoute[i], [bx, by] = smoke3RailRoute[i + 1], dx = bx - ax, dy = by - ay;
    const length = Math.hypot(dx, dy), fraction = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (length * length)));
    const distance = Math.hypot(x - ax - dx * fraction, y - ay - dy * fraction);
    if (distance < closest) {
      segment = i; progress = fraction; closest = distance; distanceAlong = at + length * fraction;
    }
    at += length;
  }
  return {segment, progress, distanceAlong};
}

export function smoke3RailKeys(sample: RailChaseSample): string[] {
  const route = smoke3RailRoute;
  const [x, y] = sample.position;
  const [fx, fy] = sample.forward;
  const {segment, progress, distanceAlong} = project(sample.position);
  let lookahead = Math.max(3, sample.speed * .65);
  let [tx, ty] = route[segment];
  for (let i = segment; i < route.length - 1; i++) {
    const [ax, ay] = route[i], [bx, by] = route[i + 1], dx = bx - ax, dy = by - ay;
    const length = Math.hypot(dx, dy), fraction = i === segment ? progress : 0;
    const left = length * (1 - fraction);
    if (lookahead <= left) {
      tx = ax + dx * (fraction + lookahead / length);
      ty = ay + dy * (fraction + lookahead / length);
      break;
    }
    [tx, ty] = [bx, by];
    lookahead -= left;
  }
  const dx = tx - x, dy = ty - y;
  const error = Math.atan2(fx * dy - fy * dx, fx * dx + fy * dy);
  const steer = error - sample.yawRate * .10;
  const gap = Math.min(...sample.roof.map(point => project(point).distanceAlong)) - distanceAlong;
  const bend = x >= 2150 && y < -1907;
  const limit = segment < 4 ? 8 : bend ? 10 : y >= -1680 ? 18 : 30;
  // The bike crosses onto the rails in the bend, so wait behind the last carriage there.
  const rearGap = project(sample.trainRear).distanceAlong - distanceAlong;
  const pace = bend && rearGap < 7 ? Math.max(0, rearGap - 2)
    : Math.min(limit, Math.max(5, sample.trainSpeed + (gap - 6) * .75));
  const keys: string[] = [];
  if (steer > .11) keys.push('ArrowLeft');
  else if (steer < -.11) keys.push('ArrowRight');
  if (sample.speed > pace + 2.5) keys.push('Space');
  else if (sample.speed < pace) keys.push('KeyW');
  return keys;
}
