const config = {
  outputFileTracingRoot: new URL('../../', import.meta.url).pathname,
  async rewrites() {
    const api = process.env.ANALYTICS_API_URL ?? 'http://127.0.0.1:4000';
    return [{ source: '/v1/events/batch', destination: api + '/v1/events/batch' }];
  },
};

export default config;
