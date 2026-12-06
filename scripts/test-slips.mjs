// 🖨 કાપલી પ્રિન્ટનો તર્ક (js/slipsheet.js): node scripts/test-slips.mjs → PASS / FAIL
import assert from 'node:assert/strict';
import * as S from '../js/slipsheet.js';

let n = 0;
const t = (name, fn) => { fn(); n++; };

t('pack', () => {
  assert.deepEqual(S.packSlips([40, 40, 40], 100, 1, 2), [[[0, 1]], [[2]]]);
  assert.deepEqual(S.packSlips([40, 40, 40, 40, 40], 100, 2, 2), [[[0, 1], [2, 3]], [[4]]]);
  assert.deepEqual(S.packSlips([150], 100, 1), [[[0]]]);
  assert.deepEqual(S.packSlips([], 100, 2), []);
});
t('fill', () => {
  assert.equal(S.copiesToFillSheet([40], 40, 100, 2, 2), 3);
  assert.equal(S.copiesToFillSheet([40], 0, 100, 2), 0);
});
t('best columns', () => assert.equal(S.bestColumns((c) => (c === 1 ? 3 : 2)), 3));
t('queue', () => assert.deepEqual(S.slipQueue(['a', 'b', 'c'], { c: 2, a: 1 }), ['a', 'c', 'c']));
t('edit docs', () => {
  const base = ['આધાર', 'રેશનકાર્ડ', 'ફોટો'];
  const e = S.makeEdit(base, ['આધાર', 'ફોટો'], ['LC', 'આધાર', ' ']);
  assert.deepEqual(e, { hide: ['રેશનકાર્ડ'], add: ['LC'] });
  assert.deepEqual(S.slipDocs(base, e), ['આધાર', 'ફોટો', 'LC']);
  assert.equal(S.makeEdit(base, base.slice(), []), null);
  assert.deepEqual(S.slipDocs(base, null), base);
});
t('footer', () => {
  const f = S.slipFooter({ shop: { on: true, text: ' કૃપા સેન્ટર ' }, person: { on: true, text: 'રાજેન' }, mobile: { on: true, text: '9999999999' } });
  assert.deepEqual(f, { shop: 'કૃપા સેન્ટર', bits: ['રાજેન', 'મો. 9999999999'] });
  assert.deepEqual(S.slipFooter({ shop: { on: false, text: 'x' }, person: { on: false, text: '' }, mobile: { on: true, text: '' } }), { shop: '', bits: [] });
});
t('read prefs', () => {
  assert.deepEqual(S.readSlipPrefs(null), S.defaultSlipPrefs());
  assert.deepEqual(S.readSlipPrefs('{bad'), S.defaultSlipPrefs());
  const p = S.readSlipPrefs(JSON.stringify({
    picked: { a: 500, b: 0, c: 'x', d: 2.4 }, columns: 7, size: 'l', brand: false,
    own: [{ id: 'own-abc', title: ' પોલીસ  ભરતી ', docs: ['આધાર', 'આધાર', '', 5] }, { id: 'bad id', title: 'x' }, { id: 'own-z', title: '' }],
    edits: { a: { hide: ['x'], add: [] }, b: { hide: [], add: [] }, c: 'no' },
    shop: { on: true, text: 'દુકાન' }, mobile: { on: 1, text: '12345678901234' },
  }));
  assert.deepEqual(p.picked, { a: 99, d: 2 });
  assert.equal(p.columns, 0);
  assert.equal(p.size, 'l');
  assert.deepEqual(p.own, [{ id: 'own-abc', title: 'પોલીસ ભરતી', docs: ['આધાર'] }]);
  assert.deepEqual(p.edits, { a: { hide: ['x'], add: [] } });
  assert.deepEqual(p.shop, { on: true, text: 'દુકાન' });
  assert.deepEqual(p.mobile, { on: false, text: '1234567890' });
  assert.equal('brand' in p, false);
});
console.log(`PASS ${n} ટેસ્ટ`);
