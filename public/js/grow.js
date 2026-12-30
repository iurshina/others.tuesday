// Text boxes grow with their content where CSS field-sizing is not supported.
if (!CSS.supports('field-sizing', 'content')) {
  const grow = (el) => {
    if (el.tagName !== 'TEXTAREA') return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  };
  document.addEventListener('input', (event) => grow(event.target));
  document.querySelectorAll('textarea').forEach(grow);
}
