// Saves the simulated ride of packages/nav/fixtures/replay.json as a trip of the test rider, over
// the real API. Prints its id.   replay-trip.mjs <phone 09…> <API log with the mock OTP>
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';

const [phone, apiLog] = process.argv.slice(2);
const api = process.env.API_URL ?? 'http://localhost:4000';
const e164 = `+98${phone.slice(1)}`;
let token;
async function call(method, url, body) {
  const r = await fetch(api + url, {
    method,
    headers: {
      ...(body && { 'content-type': 'application/json' }),
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${url}: ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const codes = () =>
  [...fs.readFileSync(apiLog, 'utf8').matchAll(/OTP for (\+98\d+): (\d{6})/g)].filter(
    (m) => m[1] === e164,
  );

const before = codes().length;
// the app asked for a code a moment ago; the API wants a minute between two
for (let i = 0; ; i++) {
  try {
    await call('POST', '/auth/otp/request', { phone: e164 });
    break;
  } catch (e) {
    if (i > 14) throw e;
    await new Promise((r) => setTimeout(r, 5000));
  }
}
while (codes().length === before) await new Promise((r) => setTimeout(r, 200));
({ accessToken: token } = await call('POST', '/auth/otp/verify', {
  phone: e164,
  code: codes().at(-1)[2],
}));
const { waypoints } = JSON.parse(
  fs.readFileSync(new URL('../../../packages/nav/fixtures/replay.json', import.meta.url), 'utf8'),
);
const plan = await call('POST', '/trips/plan', {
  waypoints: waypoints.map(([lat, lon]) => ({ lat, lon })),
});
const id = randomUUID();
await call('PUT', `/trips/${id}`, { planId: plan.planId, title: 'سفر آزمایشی' });
console.log(id);
