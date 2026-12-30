/** Template tag that escapes every interpolated value unless it is itself html`` output. */
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }

const escape = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const render = (v) => {
  if (Array.isArray(v)) return v.map(render).join('');
  if (v instanceof Safe) return v.s;
  return v === null || v === undefined || v === false ? '' : escape(v);
};

export const html = (strings, ...values) => new Safe(strings.reduce((out, s, i) => out + render(values[i - 1]) + s));

/** Small Markdown subset for the editable pages: headings, paragraphs, lists, links. */
export function markdown(source) {
  const inline = (s) => new Safe(escape(s).replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:|\/)[^\s)]*)\)/g, "<a href=\"$2\">$1</a>").replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>'));
  return source.replace(/\r\n/g, '\n').trim().split(/\n{2,}/).map((block) => {
    const heading = block.match(/^(#{1,3}) (.*)$/);
    if (heading) return heading[1].length === 1 ? html`<h1>${inline(heading[2])}</h1>` : html`<h2>${inline(heading[2])}</h2>`;
    if (block.startsWith('- ')) return html`<ul>${block.split('\n').map((l) => html`<li>${inline(l.slice(2))}</li>`)}</ul>`;
    return html`<p>${inline(block)}</p>`;
  });
}
