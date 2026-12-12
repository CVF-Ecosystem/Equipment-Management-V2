// P03 browser journey. Loaded by the local probe page; all actions use the visible UI.
(async () => {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const waitFor = async (label, predicate, timeout = 15000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const result = predicate();
      if (result) return result;
      await sleep(50);
    }
    throw new Error(`Timed out: ${label}`);
  };
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  try {
    const frame = document.createElement('iframe');
    frame.title = 'B3 P03';
    frame.src = '/';
    frame.style.cssText = 'width:1280px;height:900px;border:0';
    document.body.append(frame);
    await waitFor('application', () => frame.contentDocument?.querySelector('#role'));
    const doc = frame.contentDocument;
    const get = selector => {
      const element = doc.querySelector(selector);
      if (!element) throw new Error(`Missing ${selector}`);
      return element;
    };
    const text = selector => get(selector).textContent || '';
    const setValue = (selector, value) => {
      const element = get(selector);
      const prototype = element.tagName === 'SELECT' ? frame.contentWindow.HTMLSelectElement.prototype : frame.contentWindow.HTMLTextAreaElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value);
      element.dispatchEvent(new frame.contentWindow.Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    };
    const status = expected => waitFor(expected, () => text('#status').includes(expected));
    const role = async value => {
      setValue('#role', value);
      await waitFor(`session ${value}`, () => text('.identity').includes(value) && text('#status').includes('Sẵn sàng'));
    };
    const click = selector => { const element = get(selector); assert(!element.disabled, `${selector} disabled`); element.click(); };
    await status('Sẵn sàng');
    setValue('#note', 'Nháp báo hỏng A');
    setValue('#work', 'Nháp xử lý A');
    assert(get('#note').value && get('#work').value, 'Expected unsent text in A');
    await role('B-O');
    assert(!get('#note').value && !get('#work').value, 'Unsent text leaked to B');
    await role('B-M');
    const baselineB = text('#summary');
    await role('A-O');
    assert(get('#equipment').value === 'X', 'Expected synthetic equipment X');
    setValue('#note', 'Kiểm tra hành trình P03 bằng dữ liệu mẫu');
    click('#photo');
    await status('Đã tải ảnh thử');
    click('#report');
    await status('Đã tạo phiếu');
    const ticket = await waitFor('created ticket', () => doc.querySelector('[data-testid="ticket"].selected'));
    const id = ticket.dataset.ticketId;
    assert(id && ticket.textContent.includes('Mới báo hỏng'), 'Created ticket missing or wrong state');
    await role('A-M');
    const managerTicket = await waitFor('manager history', () => [...doc.querySelectorAll('[data-testid="ticket"]')].find(row => row.dataset.ticketId === id));
    managerTicket.click();
    click('#assign');
    await status('Đã phân công');
    assert(text('#history').includes('Đã phân công'), 'Assignment not visible in history');
    await role('A-T');
    const technicianTicket = await waitFor('technician history', () => [...doc.querySelectorAll('[data-testid="ticket"]')].find(row => row.dataset.ticketId === id));
    technicianTicket.click();
    setValue('#work', 'Đã kiểm tra và khắc phục trên dữ liệu mẫu');
    click('#close');
    await status('Đã hoàn thành');
    assert(text('#history').includes('Đã hoàn thành'), 'Closure not visible in history');
    await role('A-M');
    const closedTicket = await waitFor('manager closed history', () => [...doc.querySelectorAll('[data-testid="ticket"]')].find(row => row.dataset.ticketId === id));
    assert(closedTicket.textContent.includes('Đã hoàn thành'), 'Manager cannot see closed ticket');
    assert(/ĐÃ HOÀN THÀNH\s*[1-9]/.test(text('#summary')), 'Manager summary does not show a completed ticket');
    await role('B-M');
    assert(![...doc.querySelectorAll('[data-testid="ticket"]')].some(row => row.dataset.ticketId === id), 'Ticket leaked to unit B');
    assert(text('#summary') === baselineB, 'Unit B summary changed after unit A actions');
    document.body.dataset.ticket = id;
    document.body.dataset.verdict = 'PASS';
  } catch (error) {
    document.body.dataset.reason = error instanceof Error ? error.message : String(error);
    document.body.dataset.verdict = 'FAIL';
  }
})();
