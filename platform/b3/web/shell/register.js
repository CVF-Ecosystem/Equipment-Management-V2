// Only included by the dedicated local trial.
if (location.hostname === '127.0.0.1' && location.pathname === '/flow/index.html') {
  async function prepare() {
    if (!navigator.serviceWorker) return false;
    await navigator.serviceWorker.register('/flow/reconnect.js', {
      scope: '/flow/', updateViaCache: 'none'
    });
    await navigator.serviceWorker.ready;
    return true;
  }
  prepare().catch(() => false).then(ready => {
    document.documentElement.dataset.reconnect = ready ? 'ready' : 'unavailable';
  });
}
