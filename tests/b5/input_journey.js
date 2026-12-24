// Drive the real pages for photos, old drafts, own tickets, approvals and workbook files.
(async()=>{
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const assert=(ok,label)=>{if(!ok)throw new Error(label);};
  const frame=document.createElement('iframe');
  frame.style.cssText='width:390px;height:850px;border:0';
  document.body.append(frame);
  // Keep virtual time paced while images, IndexedDB and decompression work.
  let done=false;
  (async()=>{while(!done){await fetch('/flow/index.html',{method:'HEAD',cache:'no-store'});await sleep(50);}})();
  const find=sel=>frame.contentDocument?.querySelector(sel);
  const all=sel=>[...frame.contentDocument.querySelectorAll(sel)];
  const get=sel=>{const el=find(sel);assert(el,'Missing '+sel);return el;};
  // Chrome's virtual clock does not wait for picture decoding, but it does wait for a request.
  const realTime=()=>fetch(location.href,{cache:'no-store'});
  const wait=async(label,test)=>{
    const until=Date.now()+20000;
    document.body.dataset.step=label;
    while(Date.now()<until){if(test())return;await realTime();await sleep(10);}
    throw new Error(label+' / '+find('#status')?.textContent);
  };
  const status=label=>wait(label,()=>find('#status')?.textContent.includes(label));
  const click=async sel=>{
    await wait('enabled '+sel,()=>find(sel)&&!get(sel).disabled);
    get(sel).click();
  };
  const set=(sel,value)=>{
    const el=get(sel), win=frame.contentWindow;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);
    el.dispatchEvent(new win.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
    assert(el.value===value,'Cannot set '+sel);
  };
  const open=async page=>{
    const previous=frame.contentDocument;
    frame.src=page;
    await wait('open '+page,()=>frame.contentDocument!==previous&&frame.contentDocument?.URL.endsWith(page)&&find('#login'));
  };
  const signIn=async(user,message)=>{
    set('#site',user[0]);set('#username',user);set('#password',accounts[user]);
    await click('#login');await status(message);
  };
  const logout=async()=>{await click('#logout');await wait('logout',()=>find('#login'));};
  const layout=()=>{
    const root=frame.contentDocument.documentElement;
    assert(root.scrollWidth<=root.clientWidth,'Overflow '+root.scrollWidth+' at '+root.clientWidth);
  };
  // New controls: at least 44 px tall and 14 px text.
  const readable=(...selectors)=>{
    for(const sel of selectors){
      const el=get(sel);
      assert(el.getBoundingClientRect().height>=44,'Small target '+sel);
      assert(parseFloat(frame.contentWindow.getComputedStyle(el).fontSize)>=14,'Small text '+sel);
    }
  };
  // A second session outside the page.
  const api=async(path,token,body,key)=>{
    const headers={};
    if(!(body instanceof FormData))headers['Content-Type']='application/json';
    if(token)headers.Authorization='Bearer '+token;
    if(key)headers['Idempotency-Key']=key;
    const response=await fetch(path,{method:'POST',headers,body:body instanceof FormData?body:JSON.stringify(body)});
    assert(response.ok,'API '+path+' '+response.status);
    return response.json();
  };
  const bytesOf=async blob=>new Uint8Array(await blob.arrayBuffer());
  const picture=(width,height,left='#c00',right=left)=>{
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const context=canvas.getContext('2d');
    context.fillStyle=left;context.fillRect(0,0,width/2,height);
    context.fillStyle=right;context.fillRect(width/2,0,width/2,height);
    return new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.9));
  };
  // The same picture with an Exif block that asks for a quarter turn and carries a location.
  const turned=async blob=>{
    const jpeg=await bytesOf(blob);
    const tiff=[73,73,42,0,8,0,0,0,1,0,0x12,0x01,3,0,1,0,0,0,6,0,0,0,0,0,0,0];
    const body=[...new TextEncoder().encode('Exif\0\0'),...tiff,...new TextEncoder().encode('GPSMARK 10.76')];
    return new Blob([jpeg.slice(0,2),new Uint8Array([255,225,(body.length+2)>>8,(body.length+2)&255,...body]),jpeg.slice(2)]);
  };
  const choose=(sel,entries)=>{
    const input=get(sel), win=frame.contentWindow, list=new win.DataTransfer();
    for(const [blob,name] of entries)list.items.add(new win.File([blob],name,{type:'image/jpeg'}));
    input.files=list.files;
    input.dispatchEvent(new win.Event('change',{bubbles:true}));
  };
  const loaded=(sel,count)=>wait(count+' pictures',()=>{
    const images=all(sel);
    return images.length===count&&images.every(x=>x.complete&&x.naturalWidth>0);
  });

  async function operator(){
    await open('/flow/index.html');
    await signIn('A-NV01','Đã mở danh sách chờ');
    await wait('real input',()=>find('#photos'));
    assert(!find('#photo'),'Sample button still offered');
    await wait('no tickets',()=>find('#mine-note')?.textContent.includes('chưa gửi phiếu nào'));
    set('#description','Đèn cảnh báo sáng');
    const hint=text=>wait(text,()=>get('#photo-hint').textContent.includes(text));
    choose('#photos',[[new Blob(['khong phai anh']),'hong.jpg']]);
    await status('Không đọc được ảnh: hong.jpg');
    assert(get('#description').value==='Đèn cảnh báo sáng','Typed text lost');
    await hint('0/5');
    const small=await Promise.all([0,1,2,3,4,5].map(i=>picture(32+i,24)));
    choose('#photos',small.map((blob,i)=>[blob,'anh'+i+'.jpg']));
    await status('Chưa thêm 1 ảnh');await hint('5/5');
    assert(get('#photos').disabled,'Sixth picture could be chosen');
    readable('.pick','#save','[data-chosen="0"] button');layout();
    await click('[data-chosen="0"] button');await hint('4/5');
    choose('#photos',[[await turned(await picture(80,40,'#c00','#00c')),'xoay.jpg']]);
    await hint('5/5');
    await click('[data-chosen="0"] button');await hint('4/5');
    choose('#photos',[[await picture(3000,2000,'#090'),'lon.jpg']]);
    await hint('5/5');
    await click('#save');await status('Đã lưu nháp');
    await wait('five in draft',()=>find('[data-draft]')?.textContent.includes('5 ảnh'));
    await hint('0/5');layout();

    // The server stores the second picture but its answer is lost.
    const lose=()=>{
      const win=frame.contentWindow, original=win.fetch;
      let uploads=0;
      win.fetch=async(...args)=>{
        const response=await original.apply(win,args);
        if(new URL(response.url).pathname==='/v2/photos'&&++uploads===2){
          await response.arrayBuffer();throw new win.TypeError('Response lost');
        }
        return response;
      };
      return ()=>uploads;
    };
    lose();
    await click('[data-send]');await status('Chưa rõ kết quả');
    await logout();
    // The page is loaded again: the draft keeps the pictures, keys and the ids already received.
    await open('/flow/index.html');
    await signIn('A-NV01','Đã mở danh sách chờ');
    const win=frame.contentWindow, original=win.fetch;
    let uploads=0;
    win.fetch=(...args)=>{if(args[0]==='/v2/photos')uploads++;return original.apply(win,args);};
    await click('[data-send]');await status('Đã gửi báo hỏng');
    assert(uploads===4,'Uploads on resend '+uploads);

    await wait('own ticket',()=>find('[data-mine]'));
    const mine=get('#mine').textContent;
    for(const text of ['Xe 001','Đèn cảnh báo sáng','Chờ phân công','Báo lúc'])assert(mine.includes(text),'Missing '+text);
    assert(!/A-NV01|REPORTED|[0-9a-f]{32}/.test(mine),'Internal code shown: '+mine);
    readable('#mine-reload','[data-show-photos]');
    await click('[data-show-photos]');
    await loaded('#mine .photo img',5);
    const images=all('#mine .photo img');
    assert(images.every(x=>x.src.startsWith('blob:')&&x.naturalWidth<=1600&&x.naturalHeight<=1600),'Picture source or size');
    const sizes=images.map(x=>x.naturalWidth+'x'+x.naturalHeight);
    assert(sizes.includes('1600x1067'),'Not reduced: '+sizes);
    const upright=images.find(x=>x.naturalWidth===40&&x.naturalHeight===80);
    assert(upright,'Not turned: '+sizes);
    const canvas=document.createElement('canvas');canvas.width=40;canvas.height=80;
    const context=canvas.getContext('2d');context.drawImage(upright,0,0);
    const top=context.getImageData(20,10,1,1).data, bottom=context.getImageData(20,70,1,1).data;
    assert(top[0]>150&&top[2]<80&&bottom[2]>150&&bottom[0]<80,'Turned the wrong way');
    readable('#mine .photo');
    await click('#mine .photo');await wait('large',()=>find('#mine .photo.large'));layout();

    // Drafts saved before this change, written the way the old page stored them.
    const token=(await api('/v2/login',null,{site:'A',username:'A-NV01',password:accounts['A-NV01']})).token;
    const source=await api('/v2/offline-key',token,{});
    const secret=await crypto.subtle.importKey('raw',Uint8Array.from(atob(source.key),c=>c.charCodeAt(0)),'AES-GCM',false,['encrypt']);
    const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQqsgEAAHDAQSZuF4JAAAAAElFTkSuQmCC';
    const oldUpload=async key=>{
      const form=new FormData();
      form.append('file',new Blob([Uint8Array.from(atob(png),c=>c.charCodeAt(0))],{type:'image/png'}),'mau.png');
      return (await api('/v1/photos',token,form,key)).id;
    };
    const store=async draft=>{
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,
        additionalData:new TextEncoder().encode(JSON.stringify([source.owner,draft.id,draft.version]))},
        secret,new TextEncoder().encode(JSON.stringify(draft)));
      const db=await new Promise((resolve,reject)=>{
        const request=indexedDB.open('equipment-reports-v1');
        request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
      });
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('queue','readwrite');
        tx.objectStore('queue').put({id:draft.id,owner:source.owner,version:draft.version,iv,data});
        tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      });
      db.close();
    };
    const old=(id,description,extra)=>({id,version:1,created:Date.now(),equipmentId:'001',code:'001',description,png,
      photoKey:'photo-'+id,reportKey:'report-'+id,state:'draft',...extra});
    await store(old('old-new','Nháp cũ chưa gửi',{}));
    await store(old('old-half','Nháp cũ đã gửi ảnh',
      {version:3,state:'sending',step:'report',photoId:await oldUpload('photo-old-half')}));
    await oldUpload('photo-old-lost');
    await store(old('old-lost','Nháp cũ mất phản hồi ảnh',{version:2,state:'sending',step:'photo'}));
    await click('#reload');await status('Đã cập nhật danh sách chờ');
    await wait('old drafts',()=>all('[data-draft]').length===3);
    assert(get('[data-draft="old-new"]').textContent.includes('1 ảnh mẫu'),'Old draft label');
    for(const [i,id] of ['old-new','old-half','old-lost'].entries()){
      await click(`[data-draft="${id}"] [data-send]`);
      await wait('sent '+id,()=>!find(`[data-draft="${id}"]`)&&get('#status').textContent.includes('Đã gửi')&&!get('#reload').disabled);
      assert(all('[data-draft]').length===2-i,'Drafts left');
    }

    set('#description','Không kèm ảnh');
    await click('#save');await status('Đã lưu nháp');
    await click('[data-send]');await status('Đã gửi báo hỏng');
    await wait('five own tickets',()=>all('[data-mine]').length===5);

    // Fifty pictures already wait for a ticket: this one stays a draft that can be sent later.
    const loose=await picture(16,16);
    for(let i=0;i<50;i++){
      const form=new FormData();form.append('file',loose,'a.jpg');
      await api('/v2/photos',token,form,'loose-'+i);
    }
    set('#description','Quá giới hạn');
    choose('#photos',[[await picture(20,20),'them.jpg'],[await picture(21,20),'them2.jpg']]);
    await hint('2/5');
    await click('#save');await status('Đã lưu nháp');
    // The first picture was accepted earlier, then the limit was reached.
    const late=frame.contentWindow, real=late.fetch, keys=[];
    late.fetch=(...args)=>{
      if(args[0]!=='/v2/photos')return real.apply(late,args);
      keys.push(args[1].headers.get('Idempotency-Key'));
      return keys.length===1?Promise.resolve(new late.Response(JSON.stringify({id:'f'.repeat(32)}),{status:201})):real.apply(late,args);
    };
    await click('[data-send]');await status('50 ảnh');
    assert(keys.length===2,'Uploads before the limit '+keys.length);
    // By the time places are free that picture has expired, so everything is sent again under new keys.
    await click('[data-send]');
    await wait('sent again',()=>keys.length===3&&!get('#reload').disabled);
    assert(new Set(keys).size===3,'Expired picture reused');
    late.fetch=real;
    await wait('still a draft',()=>get('[data-draft]').dataset.state==='draft');
    assert(find('[data-send]')&&!get('[data-draft]').textContent.includes('đối soát'),'Draft needs review');
    await click('[data-cancel]');await click('[data-discard]');await status('Đã hủy');
    layout();await logout();
  }

  async function staff(){
    frame.style.width='1200px';
    const ticket=()=>all('[data-ticket]').find(x=>x.textContent.includes('Đèn cảnh báo sáng'));
    const view=async()=>{
      await wait('ticket',ticket);
      ticket().click();
      await loaded('.detail .photo img',5);
      return get('.detail .photo img').src;
    };
    await open('/flow/index.html');
    await signIn('A-M','Đã đăng nhập');
    const address=await view();
    assert(address.startsWith('blob:'),'Picture address');
    set('#technician','A-NV03');await click('#assign');await status('Đã phân công');
    await loaded('.detail .photo img',5);
    layout();frame.style.width='390px';await sleep(100);layout();readable('.detail .photo');
    const win=frame.contentWindow;
    const shown=get('.detail .photo img').src;
    await logout();
    // A picture answer that arrives after signing in again must not end the new session.
    {
      await signIn('A-M','Đã đăng nhập');
      const own=win.fetch;
      let answer;
      win.fetch=(...args)=>String(args[0]).startsWith('/v2/photos/')&&!answer
        ?new Promise(resolve=>{answer=()=>resolve(new win.Response('{}',{status:401}));}):own.apply(win,args);
      await wait('ticket',ticket);ticket().click();
      await wait('picture asked',()=>answer);
      await logout();await signIn('A-M','Đã đăng nhập');
      answer();await sleep(200);
      assert(find('#logout')&&!find('#login'),'A late answer ended the new session');
      win.fetch=own;
      await logout();
    }
    // The pictures held in memory are released.
    let gone=false;
    try{await win.fetch(shown);}catch{gone=true;}
    assert(gone,'Picture still readable after sign-out');
    await signIn('A-NV03','Đã đăng nhập');
    await view();layout();await logout();

    await open('/identity.html');
    await signIn('A-D','Đã đăng nhập');
    await wait('approve form',()=>find('#approve'));
    const approve=async(code,role,message)=>{
      set('#approve-code',code);set('#approve-role',role);
      await click('#approve');await status(message);
      await wait('answered',()=>!get('#create-account').disabled);
    };
    readable('#approve','#approve-code','#approve-role');layout();
    await approve('nv20','TECH','Đã duyệt mã');
    await approve('NV20','OPERATOR','Mã này đã được dùng');
    await approve('NV20','TECH','Đã duyệt mã');
    await approve('M','TECH','Mã này đã được dùng');
    await approve('nhân viên','TECH','Mã chỉ gồm');
    frame.style.width='1200px';await sleep(100);layout();
    await logout();
  }

  async function workbooks(){
    await open('/import/index.html');
    await signIn('C-M','Đã đăng nhập');
    await wait('file control',()=>find('#file'));
    readable('#sample-file','.pick');layout();
    const seen=[];
    new frame.contentWindow.MutationObserver(()=>{
      const text=find('#status')?.textContent;
      if(text&&text!==seen.at(-1))seen.push(text);
    }).observe(frame.contentDocument.body,{subtree:true,childList:true,characterData:true});
    const read=async(blob,name)=>{
      await wait('ready for '+name,()=>!get('#file').disabled);
      seen.length=0;
      choose('#file',[[blob,name]]);
      await wait(name,()=>seen.some(x=>x.includes('Đang đọc tệp '+name))&&!get('#file').disabled
        &&!get('#status').textContent.includes('Đang đọc'));
    };
    const cases=await (await fetch('/input-fixtures/index.json')).json();
    for(const {file,name,expected} of cases){
      await read(await (await fetch('/input-fixtures/'+file)).blob(),name);
      const errors=find('#errors')?.textContent??'';
      const shown=name+': '+get('#status').textContent+' '+errors.slice(0,300);
      if(!expected.length){
        assert(!errors&&get('#status').textContent.includes('Đã đọc tệp')&&!get('#confirm').disabled,shown);
        const cells=all('.preview-area td').map(x=>x.textContent);
        if(name==='chu-dinh-dang.xlsx')assert(cells.includes('Xe nâng'),'Rich text '+cells);
        if(name==='excel-luu-lai.xlsx')assert(cells.includes('007')&&cells.includes('Xe nâng 07'),'Excel rows '+cells);
      }else{
        for(const text of expected)assert(errors.includes(text),'Expected "'+text+'" for '+shown);
        assert(!find('#confirm')||get('#confirm').disabled,'Refused file can be confirmed: '+name);
      }
      layout();
    }
    // The offered sample is read back and imported.
    const prototype=frame.contentWindow.HTMLAnchorElement.prototype, original=prototype.click;
    let link;
    prototype.click=function(){link={name:this.download,address:this.href};};
    await click('#sample-file');
    prototype.click=original;
    assert(link?.name==='mau-danh-muc.xlsx','No download');
    await read(await (await frame.contentWindow.fetch(link.address)).blob(),'mau-danh-muc.xlsx');
    await click('#confirm');await status('Đã xác nhận nhập danh mục');
    await wait('counts',()=>all('#counts strong').map(x=>x.textContent).join()==='1,1,2,2,2');
    layout();await logout();
  }

  try{
    await {operator,staff,import:workbooks}[accounts.inputPart]();
    document.body.dataset.verdict='PASS';
  }catch(e){
    document.body.dataset.reason=(document.body.dataset.step||'')+' | '+e.message;
    document.body.dataset.verdict='FAIL';
  }finally{done=true;}
})();
