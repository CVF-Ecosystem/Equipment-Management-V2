"""Offline Chrome smoke test. Run from V2 root, no server or third-party modules."""

import os
import re
import subprocess
import sys
from html import escape
from pathlib import Path
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[2]
source = root / "docs/specs/B4_PREVIEW.html"
chrome = Path(
    os.environ.get(
        "B4_BROWSER", r"C:\Program Files\Google\Chrome\Application\chrome.exe"
    )
)
runtime = root / ".cvf/runtime"
runtime.mkdir(exist_ok=True, parents=True)
test = r"""
<script>
try{
const check=(ok,name)=>{if(!ok)throw Error(name)}
const click=id=>{check(el(id)&&!el(id).disabled,'action '+id);el(id).focus();el(id).click()}
const type=(id,val)=>{el(id).value=val;el(id).dispatchEvent(new Event('input'))}
const select=(id,val)=>{el(id).value=val;el(id).dispatchEvent(new Event('change'))}
const fits=label=>{
 check(document.documentElement.scrollWidth<=innerWidth+1,label+' width')
 check(!panel.open||panel.scrollWidth<=panel.clientWidth+1,label+' modal width')
 for(const b of document.querySelectorAll(panel.open?'dialog button,dialog textarea':'button,input,select')){
  const r=b.getBoundingClientRect()
  if(!r.width)continue
  check(r.left>=-1&&r.right<=innerWidth+1,label+' overflow '+b.id)
  check(b.scrollWidth<=b.clientWidth+1,label+' clipped '+b.textContent)
 }
}
const openRow=id=>{const btn=document.querySelector('[data-open="'+id+'"]');check(btn,'row '+id);btn.focus();btn.click();fits('open '+id);return btn}
fits('home')
const key=k=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}))
key('/');check(document.activeElement===query,'search shortcut')
type('search','P-1058');key('Enter');check(panel.open&&el('title').textContent.includes('P-1058'),'enter result')
key('Escape');check(!panel.open&&document.activeElement.dataset.open==='P-1058','escape focus')
type('search','')
el('stats').children[0].click();check(filter.value==='0','status card');el('stats').children[0].click()
check(!filter.value,'status toggle')
click('next');check(page===1,'next');click('prev');check(page===0,'prev')
select('filter','1');check([...document.querySelectorAll('td .tag')].every(n=>n.textContent==='Đang sửa'),'filter')
click('units');type('search','xe nang');check(el('list').textContent.includes('XN-01'),'name')
type('search','XN-01');const origin=openRow('XN-01');click('dismiss')
check(document.activeElement===origin&&query.value==='XN-01','return focus')
openRow('XN-01');click('report');fits('report');click('send');check(el('problem').textContent,'blank')
type('note','Lỗi thử <b>');click('send')
check(tickets.length===59&&tickets[0].v.id==='XN-01','report once')
openRow('P-1059');check(!el('assign')&&!el('finish')&&detail.textContent.includes('<b>'),'role and text')
click('dismiss');select('account','m');openRow('P-1059');click('assign')
select('account','t');openRow('P-1059');fits('close');click('finish');check(el('problem').textContent,'empty work')
type('work','Kiểm tra gioăng');click('finish');check(tickets[0].state===2,'close')
select('account','o');openRow('P-1059');check(detail.textContent.includes('Kiểm tra gioăng'),'history')
click('asset');check(detail.textContent.includes('P-1059'),'profile');click('dismiss')
type('search','none-999');click('retry');check(!query.value,'clear')
for(const m of ['loading','error','empty']){select('mode',m);fits(m);click('retry');check(mode.value==='ok','retry')}
select('mode','offline');type('search','none-999');click('retry')
check(!query.value&&mode.value==='offline'&&el('notice').textContent.includes('mất mạng'),'clear filters keeps offline')
click('add');type('note','Nháp riêng A');click('send')
check(tickets.length===59&&el('problem').textContent.includes('Mất mạng'),'offline')
select('vehicle','ĐK-02');check(!el('note').value,'separate unit')
panel.dispatchEvent(new Event('cancel',{cancelable:true}));check(!panel.open&&document.activeElement===el('add'),'cancel')
select('account','p');click('add');check(!el('note').value,'separate user');click('dismiss')
select('account','o');select('mode','ok');click('add');check(el('note').value==='Nháp riêng A','restore')
click('send');check(tickets.length===60,'resend');click('add');check(!el('note').value,'clear draft');click('dismiss')
document.body.dataset.verdict='PASS '+innerWidth+'x'+innerHeight
}catch(ex){document.body.dataset.verdict='FAIL '+ex.message}
</script>"""
with TemporaryDirectory(dir=runtime, prefix="b4-") as tmp:
    path = Path(tmp)
    html = source.read_text(encoding="utf-8-sig")
    probe = path / "probe.html"
    args = [
        str(chrome),
        "--headless",
        "--disable-background-networking",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-sync",
        "--disable-extensions",
        "--disable-component-update",
        "--disable-gpu",
        "--no-proxy-server",
        "--user-data-dir=" + str(path / "profile"),
    ]

    def run(*extra):
        p = subprocess.run([*args, *extra], capture_output=True, timeout=35, check=True)
        return p.stdout.decode("utf8", errors="replace")

    def frame(w, h, body):
        return f'<!doctype html><meta charset="utf-8"><body style="margin:0"><iframe style="display:block;border:0" width="{w}" height="{h}" srcdoc="{escape(body)}"></iframe></body>'

    for w, h, scale in [(1366, 900, 1), (390, 844, 1), (320, 680, 1), (1280, 900, 2)]:
        js = test.replace(
            "document.body.dataset.verdict", "parent.document.body.dataset.verdict"
        )
        body = html.replace("</html>", js + "</html>").replace(
            "</style>", f"body{{zoom:{scale}}}</style>"
        )
        probe.write_text(frame(w, h, body), encoding="utf8")
        output = run(f"--window-size={w},{h}", "--dump-dom", probe.as_uri())
        result = re.search(r'<body[^>]*data-verdict="([^"]*)"', output)
        print(w, scale, result[1] if result else "NO RESULT", flush=True)
        if not result or result[1] != f"PASS {w}x{h}":
            sys.exit(1)
    if "--screenshots" in sys.argv:
        for w, h in [(1366, 900), (390, 844)]:
            dest = root / f"docs/reviews/B4/home-{w}.png"
            probe.write_text(frame(w, h, html), encoding="utf8")
            run(f"--window-size={w},{h}", f"--screenshot={dest}", probe.as_uri())
            assert dest.is_file()
