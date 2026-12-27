import WebSocket from 'ws';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const WS_BASE = BASE.replace(/^http/, 'ws');
const MATCH = '/api/matches/demo';
const CLIENTS = Number(process.env.CLIENTS ?? 500);
const results = [];
const run = Date.now();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function check(name, fn) {
  try {
    await fn();
    results.push(true);
    console.log(`PASS  ${name}`);
  } catch (error) {
    results.push(false);
    console.log(`FAIL  ${name}: ${error.message}`);
  }
}

async function api(method, path, { token, body } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const response = await fetch(BASE + path, {
    method,
    headers,
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

const ok = (response) => response.status >= 200 && response.status < 300;
const rejected = (response) => response.status >= 400 && response.status < 500;

async function signup(label, extra = {}) {
  const account = {
    email: `judge-${label}-${run}@example.com`,
    password: 'Judge-pass-123!',
    name: `Judge ${label} ${run}`,
    ...extra,
  };
  const response = await api('POST', '/api/auth/signup', { body: account });
  assert(ok(response) && response.data?.token && response.data?.user, `signup gave ${response.status}`);
  return { ...account, token: response.data.token };
}

async function ballsSince(seq) {
  const response = await api('GET', `${MATCH}/balls?since=${seq}`);
  assert(response.status === 200 && Array.isArray(response.data?.balls), `balls gave ${response.status}`);
  return response.data.balls;
}

async function latestBall() {
  const balls = await ballsSince(0);
  assert(balls.length > 0, 'no balls stored');
  return balls.at(-1);
}

async function waitForBall(predicate, timeout) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const ball = await latestBall();
    if (predicate(ball)) return ball;
    await sleep(500);
  }
  throw new Error('timed out waiting for the match to advance');
}

function openSocket(since, onBall) {
  const socket = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${since}`);
  socket.on('message', (raw) => {
    const message = JSON.parse(raw);
    if (message.type === 'ball') onBall(message, Date.now());
  });
  socket.on('error', () => {});
  return socket;
}

async function collect(since, count) {
  const received = [];
  const socket = openSocket(since, (ball, at) => received.push({ seq: ball.seq, at }));
  const deadline = Date.now() + count * 3500 + 5000;
  while (received.length < count && Date.now() < deadline) await sleep(100);
  socket.terminate();
  assert(received.length >= count, `only ${received.length} of ${count} balls arrived`);
  return received;
}

function assertContiguous(balls, since) {
  balls.forEach((ball, index) => {
    const expected = since + index + 1;
    assert(ball.seq === expected, `expected seq ${expected}, got ${ball.seq}`);
  });
}

async function main() {
  let fan;
  let other;

  await check('health', async () => {
    const response = await api('GET', '/api/health');
    assert(response.status === 200 && response.data?.status === 'ok', `got ${response.status}`);
  });

  await check('signup and login', async () => {
    fan = await signup('fan');
    other = await signup('other');
    const response = await api('POST', '/api/auth/login', { body: { email: fan.email, password: fan.password } });
    assert(ok(response) && response.data?.token && response.data?.user, `login gave ${response.status}`);
  });
  if (!fan || !other) return;

  await check('bad auth is rejected', async () => {
    const wrong = await api('POST', '/api/auth/login', { body: { email: fan.email, password: 'wrong-pass-1' } });
    assert(wrong.status === 401 || wrong.status === 400, `wrong password gave ${wrong.status}`);
    const again = await api('POST', '/api/auth/signup', { body: { email: fan.email, password: fan.password, name: 'Dup' } });
    assert(rejected(again), `duplicate email gave ${again.status}`);
    const forged = await api('POST', `${MATCH}/chat`, { token: 'not-a-token', body: { text: 'hi' } });
    assert(forged.status === 401, `forged token gave ${forged.status}`);
  });

  await check('matches list includes demo', async () => {
    const response = await api('GET', '/api/matches');
    assert(response.status === 200 && JSON.stringify(response.data).includes('"demo"'), `got ${response.status}`);
  });

  await check('balls since returns only later balls in order', async () => {
    const last = await latestBall();
    const since = Math.max(0, last.seq - 10);
    assertContiguous((await ballsSince(since)).slice(0, 10), since);
  });

  await check('websocket replay, order and cadence', async () => {
    const since = Math.max(0, (await latestBall()).seq - 5);
    const balls = await collect(since, 9);
    assertContiguous(balls, since);
    const live = balls.slice(6);
    live.slice(1).forEach((ball, index) => {
      const gap = ball.at - live[index].at;
      assert(gap <= 3200, `gap of ${gap} ms between live balls`);
    });
  });

  await check('reconnect after 10s misses nothing', async () => {
    const start = (await latestBall()).seq;
    const first = await collect(start, 2);
    const lastSeen = first.at(-1).seq;
    await sleep(10000);
    assertContiguous(await collect(lastSeen, 6), lastSeen);
  });

  await check('invalid prediction bucket is rejected', async () => {
    const ball = await latestBall();
    const response = await api('POST', `${MATCH}/predictions`, {
      token: fan.token,
      body: { innings: ball.innings, over: ball.over + 1, bucket: '99' },
    });
    assert(rejected(response), `got ${response.status}`);
  });

  await check('prediction once, then locked, then scored', async () => {
    const ball = await waitForBall((b) => b.over < 18, 180000);
    const target = { innings: ball.innings, over: ball.over + 1, bucket: '6-10' };
    const first = await api('POST', `${MATCH}/predictions`, { token: fan.token, body: target });
    assert(ok(first), `open over gave ${first.status}`);
    const second = await api('POST', `${MATCH}/predictions`, { token: fan.token, body: { ...target, bucket: '11+' } });
    assert(rejected(second), `second prediction gave ${second.status}`);
    await waitForBall((b) => b.innings === target.innings && b.over >= target.over, 40000);
    const late = await api('POST', `${MATCH}/predictions`, { token: other.token, body: target });
    assert(rejected(late), `started over accepted a prediction with ${late.status}`);
    await waitForBall((b) => b.innings !== target.innings || b.over > target.over, 45000);
    await sleep(2000);
    const board = await api('GET', `${MATCH}/leaderboard`, { token: fan.token });
    assert(board.status === 200, `leaderboard gave ${board.status}`);
    assert(JSON.stringify(board.data).includes(fan.name), 'fan is missing from the leaderboard');
  });

  await check('chat rate limit gives 429 on the sixth message', async () => {
    const chatter = await signup('chatter');
    const started = Date.now();
    const statuses = [];
    for (let i = 1; i <= 6; i += 1) {
      const response = await api('POST', `${MATCH}/chat`, { token: chatter.token, body: { text: `good shot ${i}` } });
      statuses.push(response.status);
    }
    assert(Date.now() - started < 10000, 'six messages took over 10s, so moderation is too slow');
    assert(statuses.slice(0, 5).every((status) => status < 300), `first five: ${statuses.join(', ')}`);
    assert(statuses[5] === 429, `sixth gave ${statuses[5]}`);
  });

  await check('moderation blocks abuse with 422', async () => {
    const abuser = await signup('abuser');
    const response = await api('POST', `${MATCH}/chat`, {
      token: abuser.token,
      body: { text: 'you are a worthless idiot, go die' },
    });
    assert(response.status === 422, `got ${response.status}`);
  });

  await check('ask answers from data and refuses the rest', async () => {
    const known = await api('POST', `${MATCH}/ask`, { token: fan.token, body: { question: 'Who is the top scorer?' } });
    assert(ok(known) && typeof known.data?.answer === 'string', `got ${known.status}`);
    console.log(`      top scorer: ${known.data.answer}`);
    const unknown = await api('POST', `${MATCH}/ask`, {
      token: fan.token,
      body: { question: 'What will the weather be tomorrow?' },
    });
    assert(ok(unknown), `got ${unknown.status}`);
    console.log(`      weather: ${unknown.data.answer}`);
    assert(/can.?t|cannot|don.?t|not able|no data|unable/i.test(unknown.data.answer), 'did not clearly refuse');
  });

  await check('simulate is admin only', async () => {
    const anonymous = await api('POST', `${MATCH}/simulate`, { body: {} });
    assert(anonymous.status === 401, `no token gave ${anonymous.status}`);
    const sneaky = await signup('sneaky', { role: 'admin' }).catch(() => fan);
    for (const token of [fan.token, sneaky.token]) {
      const response = await api('POST', `${MATCH}/simulate`, { token, body: {} });
      assert(response.status === 403, `fan gave ${response.status}`);
    }
    const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
    assert(email && password, 'set ADMIN_EMAIL and ADMIN_PASSWORD to test the admin path');
    const login = await api('POST', '/api/auth/login', { body: { email, password } });
    const response = await api('POST', `${MATCH}/simulate`, { token: login.data?.token, body: {} });
    assert(ok(response), `admin gave ${response.status}`);
  });

  await check(`load: ${CLIENTS} websocket clients`, loadTest);
}

async function loadTest() {
  const since = (await latestBall()).seq;
  const arrivals = new Map();
  const sockets = [];
  let opened = 0;

  for (let i = 0; i < CLIENTS; i += 1) {
    const socket = openSocket(since, (ball, at) => {
      if (!arrivals.has(ball.seq)) arrivals.set(ball.seq, []);
      arrivals.get(ball.seq).push(at);
    });
    socket.on('open', () => (opened += 1));
    sockets.push(socket);
    if (i % 50 === 49) await sleep(100);
  }

  await sleep(3000);
  const measureFrom = (await latestBall()).seq + 1;
  await sleep(30000);
  const measureTo = (await latestBall()).seq - 1;
  await sleep(2000);
  sockets.forEach((socket) => socket.terminate());

  const delays = [];
  let missing = 0;
  for (let seq = measureFrom; seq <= measureTo; seq += 1) {
    const times = arrivals.get(seq) ?? [];
    missing += CLIENTS - times.length;
    const first = Math.min(...times);
    times.forEach((time) => delays.push(time - first));
  }
  delays.sort((a, b) => a - b);
  const at = (q) => delays[Math.floor(q * (delays.length - 1))];
  console.log(`      opened ${opened}/${CLIENTS}, balls ${measureTo - measureFrom + 1}, missing ${missing}`);
  console.log(`      fan-out spread ms: p50 ${at(0.5)}, p95 ${at(0.95)}, p99 ${at(0.99)}, max ${at(1)}`);
  assert(opened === CLIENTS, 'not every client connected');
  assert(delays.length > 0 && missing === 0, 'some clients missed balls');
  assert(at(1) < 1000, 'slowest delivery spread is 1s or more');
}

await main().catch((error) => {
  console.log(`FAIL  script stopped: ${error.message}`);
  results.push(false);
});

const failed = results.filter((passed) => !passed).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
