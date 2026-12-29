type Child = Node | string | null | false | undefined;
/** Small helper to build elements; text always goes in as text, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k.startsWith('aria-')) e.setAttribute(k, String(v)); // These need the words "true" and "false".
    else if (k === 'style') e.style.cssText = v; else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, String(v));
  }
  e.append(...kids.filter((c): c is Node | string => c !== null && c !== false && c !== undefined));
  return e;
}
export const btn = (text: string, go: () => void, cls = '', props: Record<string, any> = {}) => h('button', { type: 'button', class: `btn ${cls}`, onclick: go, ...props }, text);
/** Changes a text only when it is different, so the page does not work every frame. */
export const put = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; };
