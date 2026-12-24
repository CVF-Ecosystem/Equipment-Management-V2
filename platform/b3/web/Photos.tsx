import React, {useEffect, useState} from 'react';

export type LoadPhoto = (id: string) => Promise<Blob>;

// The picture is fetched with the session header and shown from memory, so no address carries the session.
function Photo({id, name, load}: {id: string; name: string; load: LoadPhoto}) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [large, setLarge] = useState(false);
  useEffect(() => {
    let gone = false, made = '';
    load(id).then(blob => {
      if (gone) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
    }).catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [id]);
  if (failed) return <span className="photo-missing">Không tải được {name}.</span>;
  if (!url) return <span className="photo-missing">Đang tải {name}…</span>;
  return <button type="button" className={large ? 'photo large' : 'photo'} aria-expanded={large}
    title={large ? 'Thu nhỏ' : 'Xem lớn'} onClick={() => setLarge(!large)}><img src={url} alt={name}/></button>;
}

export function Photos({ids, load}: {ids: string[]; load: LoadPhoto}) {
  return <div className="photos">{ids.map((id, i) => <Photo key={id} id={id} name={'ảnh ' + (i + 1)} load={load}/>)}</div>;
}
