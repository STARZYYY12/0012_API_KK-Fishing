// Tes pengaman: reset database (sync force) hanya boleh pada DB berakhiran _test.
const { pastikanDbTest } = require('./helpers/guards');

describe('Pengaman tes: database harus berakhiran _test', () => {
  it('menolak database development "KK_Fishing"', () => {
    expect(() => pastikanDbTest({ config: { database: 'KK_Fishing' } })).toThrow(/_test/);
  });

  it('menolak nama database kosong', () => {
    expect(() => pastikanDbTest({ config: {} })).toThrow(/tidak terbaca/);
  });

  it('menerima database tes "kk_fishing_test"', () => {
    expect(pastikanDbTest({ config: { database: 'kk_fishing_test' } })).toBe('kk_fishing_test');
  });
});
