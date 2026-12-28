const registry = [];

export function test(name, fn) {
  registry.push({ name, fn });
}

export function assertEqual(actual, expected, message = '') {
  if (actual !== expected) {
    throw new Error(`${message ? message + ': ' : ''}expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

export function assertDeepEqual(actual, expected, message = '') {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`${message ? message + ': ' : ''}expected ${e}, got ${a}`);
  }
}

export function assertTrue(cond, message = 'expected condition to be true') {
  if (!cond) {
    throw new Error(message);
  }
}

export async function runAllTests() {
  const lines = [];
  let passed = 0;
  let failed = 0;

  for (const item of registry) {
    try {
      await item.fn();
      passed++;
      lines.push(`[PASS] ${item.name}`);
    } catch (err) {
      failed++;
      lines.push(`[FAIL] ${item.name} -> ${err && err.message ? err.message : String(err)}`);
    }
  }

  return { passed, failed, total: registry.length, lines };
}
