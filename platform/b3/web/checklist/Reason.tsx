import React, {useState} from 'react';

// free: only closes the box, so it needs no reason.
type Action = {id: string; label: string; primary?: boolean; free?: boolean; run: (reason: string) => void};

// A decision and its reason. Nothing is written beforehand, and a missing reason puts the keyboard on the box.
export function Reason({id, disabled, actions}: {id: string; disabled: boolean; actions: Action[]}) {
  const [reason, setReason] = useState(''), [missing, setMissing] = useState(false);
  function run(action: Action) {
    if (action.free || reason.trim()) return action.run(reason.trim());
    setMissing(true);
    document.getElementById(id)?.focus();
  }
  return <div className="decision">
    <label>Lý do (bắt buộc)<textarea id={id} data-reason rows={2} maxLength={500} disabled={disabled} value={reason}
      aria-invalid={missing && !reason.trim()} onChange={e => setReason(e.target.value)}/></label>
    {missing && !reason.trim() && <p className="review" role="alert">Cần ghi lý do trước khi xác nhận.</p>}
    <div className="actions">
      {actions.map(action => <button key={action.id} data-action={action.id} disabled={disabled}
        className={action.primary ? 'primary' : undefined} onClick={() => run(action)}>{action.label}</button>)}
    </div>
  </div>;
}
