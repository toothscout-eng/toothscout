// Cloudflare Worker scheduled event, no public dispatch endpoint.
export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      const res = await fetch(env.TOOTHSCOUT_FUNCTION_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-toothscout-dispatch-key': env.TOOTHSCOUT_DISPATCH_KEY },
        body: '{}'
      });
      if (!res.ok) throw new Error(`ToothScout dispatcher HTTP ${res.status}`);
      const result = await res.json();
      console.log('ToothScout dispatcher', result);
    })());
  }
};
