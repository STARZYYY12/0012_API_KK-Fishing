const request = require('supertest');
const app = require('../app');

describe('GET /api/health', () => {
  it('should return 200 and ok status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
