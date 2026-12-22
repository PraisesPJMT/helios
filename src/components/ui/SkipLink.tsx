/**
 * The first thing Tab reaches: it skips the rail and the corners to what the page is for. It is a
 * button, not a "#main" link, because the address after # is the page itself here.
 */
export function SkipLink() {
  const skip = () => {
    const main = document.querySelector<HTMLElement>('main');
    if (!main) return;
    const first = main.querySelector<HTMLElement>('h1 ~ * :is(input, textarea, [contenteditable=true]), input[type=search], [role=combobox]');
    if (first) return first.focus();
    main.tabIndex = -1;
    main.focus();
  };
  return (
    <button type="button" onClick={skip} className="skip-link">
      Skip to content
    </button>
  );
}
