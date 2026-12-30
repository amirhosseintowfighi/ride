/**
 * Our Zarinpal adapter against their sandbox: no database, no web app, and never real money.
 *   pnpm --filter @ride/api zarinpal:check
 * Run it from a network that reaches Zarinpal. It asks for two payments; you pay the first on their
 * test page and break off the second. What to look at: docs/manual-tests/W7.md (b).
 * Without ZARINPAL_MERCHANT_ID it tries a random one, which the sandbox is said to accept.
 * It prints status and result codes, and never the merchant ID.
 */
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { ZarinpalPaymentProvider } from '../src/providers/zarinpal';

const PORT = 3001; // of apps/web, which must not run meanwhile
const WAIT_MS = 10 * 60_000;
const AMOUNT_TOMAN = 149_000;

const print = (s: string) => process.stdout.write(`${s}\n`);
let failed = 0;
function check(what: string, ok: boolean, seen = '') {
  if (!ok) failed++;
  print(`${ok ? 'PASS' : 'FAIL'}  ${what}${seen && ` (${seen})`}`);
}

const ownId = process.env.ZARINPAL_MERCHANT_ID;
const provider = new ZarinpalPaymentProvider({
  merchantId: ownId || randomUUID(),
  accessToken: '',
  terminalId: '',
  webUrl: `http://localhost:${PORT}`,
  sandbox: true, // fixed, whatever ZARINPAL_SANDBOX says
  fetch: async (url, init) => {
    const res = await fetch(url, init);
    const a = await res
      .clone()
      .json()
      .catch(() => null);
    const code = a?.data?.code ?? a?.errors?.code ?? 'none';
    print(`      ${new URL(String(url)).pathname}: HTTP ${res.status}, code ${String(code)}`);
    return res;
  },
});

const arrived = new Map<string, (q: URLSearchParams) => void>();
const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  const id = /^\/business\/pay\/([^/]+)\/back$/.exec(url.pathname)?.[1] ?? '';
  arrived.get(id)?.(url.searchParams);
  res.end('Back from Zarinpal. Look at the terminal.');
});
await new Promise<void>((done, fail) =>
  server.once('error', fail).listen(PORT, 'localhost', () => done()),
);

function comesBack(id: string) {
  return new Promise<Record<string, string>>((done, fail) => {
    const late = setTimeout(() => fail(new Error('nobody came back in 10 minutes')), WAIT_MS);
    arrived.set(id, (q) => {
      clearTimeout(late);
      done(Object.fromEntries(q));
    });
  });
}

try {
  print(`Merchant ID: ${ownId ? 'from the environment' : 'a random one'}`);
  for (const pay of [true, false]) {
    print(pay ? '\n1. A payment that is made' : '\n2. A payment that is broken off');
    const id = randomUUID();
    const { reference, url } = await provider.start({
      id,
      amountToman: AMOUNT_TOMAN,
      description: 'sandbox check',
    });
    check('the payment is opened', true);
    const amountToman = AMOUNT_TOMAN;
    const before = await provider.verify({ reference, amountToman, result: null });
    check('before paying it counts as not paid', before === null);
    print(`\n  Open: ${url}\n  It must show 1,490,000 rials (149,000 toman).`);
    print(pay ? '  Pay there.\n' : '  Break off there.\n');
    const result = await comesBack(id);
    check('it is the same payment', result.Authority === reference);
    check(`the status is ${pay ? 'OK' : 'NOK'}`, result.Status === (pay ? 'OK' : 'NOK'));
    // without the browser's word, so that Zarinpal is asked in both cases
    const after = await provider.verify({ reference, amountToman, result: null });
    check(pay ? 'Zarinpal says it is paid' : 'Zarinpal says it is not paid', pay === !!after);
    if (after) {
      const again = await provider.verify({ reference, amountToman, result: null });
      check('asked twice, the receipt is the same', again?.receipt === after.receipt);
    }
  }
} catch (e) {
  const cause = e instanceof Error && e.cause instanceof Error ? `: ${e.cause.message}` : '';
  check('no error on the way', false, `${e instanceof Error ? e.message : String(e)}${cause}`);
}
server.close();
server.closeAllConnections();
print(
  failed ? `\n${failed} failed` : '\nAll passed. Did their page show 1,490,000 rials both times?',
);
process.exit(failed ? 1 : 0);
