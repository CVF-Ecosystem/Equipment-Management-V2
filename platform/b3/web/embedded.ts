import {useEffect, useState} from 'react';

// What a page gets when it runs inside the one application, instead of with its own sign-in.
export type Embedded = {
  // Shared by every page of one sign-in. The application empties it when that sign-in ends, so
  // work still running on a page that was left can no longer speak for the person who signed out.
  token: {current: string};
  user: {site: string; member: string; role: string};
  // The server refused this sign-in: the application clears the screen and returns to it.
  end: () => void;
  // A change without an answer is kept on this page only, so leaving the page would lose it.
  hold: (pending: boolean) => void;
};

// What to show for a failure. The browser's own English text for a lost connection is never shown.
export function said(error: unknown) {
  if (!(error instanceof Error)) return 'Chưa hoàn tất.';
  const unanswered = error instanceof SyntaxError || (error instanceof TypeError && !/[À-ỹ]/.test(error.message));
  return unanswered ? 'Không nhận được trả lời của máy chủ, chưa rõ kết quả. Kiểm tra kết nối và xem lại dữ liệu trước khi làm lại.'
    : error.message;
}

// On a narrow screen the details are below the list, so choosing a row brings them into view.
export function useReveal(app: Embedded | undefined, selected: string, details: string) {
  useEffect(() => {
    if (!app || !selected) return;
    const place = document.querySelector(details);
    if (place && place.getBoundingClientRect().top > window.innerHeight * 0.7) place.scrollIntoView();
  }, [selected]);
}

// Arriving from a figure of the overview: the chosen item is brought into view once it is on screen,
// and takes the keyboard focus, so that it is read out and the next key press continues from it.
export function useShow(place: string) {
  useEffect(() => {
    const element = place ? document.querySelector<HTMLElement>(place) : null;
    if (!element) return;
    element.tabIndex = -1;
    element.focus({preventScroll: true});
    element.scrollIntoView();
  }, [place]);
}

// V01: a vehicle reads `code · name`. The names are the ones the Checklist gives this person, for the vehicles the
// person may see. They only help reading: until they are here, or without them, the code stands alone as before.
export function useVehicleLabel(token: Embedded['token'] | undefined, again?: unknown) {
  const [names, setNames] = useState(new Map<string, string>());
  useEffect(() => {
    const used = token?.current;
    if (!used) return;
    let left = false;
    fetch('/v2/checklist/assets', {headers: {Authorization: 'Bearer ' + used}})
      .then(response => response.ok ? response.json() : null)
      .then((value: {assets: {id: string; name: string | null}[]} | null) => {
        if (value && !left && token.current === used) {
          setNames(new Map(value.assets.flatMap(({id, name}) => name ? [[id, name] as const] : [])));
        }
      }).catch(() => {});
    return () => { left = true; };
  }, [again]);
  return ({id, code}: {id: string; code: string}) => names.has(id) ? `${code} · ${names.get(id)}` : code;
}

// Loads the page at once, since nobody signs in on it, and reports a change still waiting for its answer.
export function useEmbedded(app: Embedded | undefined, load: () => unknown, pending = false) {
  useEffect(() => { if (app) load(); }, []);
  useEffect(() => { app?.hold(pending); }, [pending]);
}
