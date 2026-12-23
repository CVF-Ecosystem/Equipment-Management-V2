// Message for a 429 answer: sign-in is paused for this name, or too much password work is queued.
export function loginWait(response: Response, code: unknown) {
  const seconds = Number(response.headers.get('Retry-After')) || 60;
  const wait = seconds < 60 ? `${seconds} giây` : `${Math.ceil(seconds / 60)} phút`;
  return code === 'BUSY' ? `Máy chủ đang bận. Hãy thử lại sau ${wait}.`
    : `Đăng nhập sai quá nhiều lần. Hãy thử lại sau ${wait}.`;
}
