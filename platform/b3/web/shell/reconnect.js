// A failed navigation may show public instructions, never application state.
const page = new URL('/flow/index.html', self.location.origin).href;
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate' || request.url !== page) return;
  event.respondWith(fetch(request, { cache: 'no-store' }).catch(() => new Response(
    `<!doctype html><html lang="vi"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Chưa kết nối được · Sửa chữa thiết bị</title>
    <style>
    body{margin:0;background:#f2f6f7;color:#14363d;font:1.05rem/1.55 system-ui}
    main{margin:12vh auto;padding:1.5rem;max-width:29rem}
    strong{color:#08675e}h1{font-size:1.7rem;line-height:1.25}
    a{display:inline-block;background:#08675e;color:white;padding:.8rem 1.6rem;
      border-radius:.6rem;text-decoration:none;font-weight:600;margin-top:.6rem}
    a:focus-visible{outline:3px solid #14363d;outline-offset:4px}
    </style><main><strong>Sửa chữa thiết bị</strong>
    <h1>Chưa kết nối được với máy chủ</h1>
    <p>Kiểm tra kết nối rồi thử lại. Đăng nhập đúng tài khoản và đơn vị để mở danh sách chờ.</p>
    <p>Phiếu trong danh sách chờ chỉ được gửi khi bạn chọn gửi.</p>
    <a id="reconnect" href="/flow/index.html">Thử lại</a></main></html>`,
    { headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
    } }
  )));
});
