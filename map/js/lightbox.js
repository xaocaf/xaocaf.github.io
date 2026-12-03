// lightbox: one photo or video on true black, like the site's full view.
// full-size files are only requested here, never by the packs.

const $ = (id) => document.getElementById(id);

function el(tag, props = {}) {
  return Object.assign(document.createElement(tag), props);
}

export function createLightbox({ onStep } = {}) {
  const box = $("lightbox");
  const stage = $("lightbox-media");
  const caption = $("lightbox-text");
  const controls = ["lightbox-prev", "lightbox-next", "lightbox-close"].map($);
  let items = [];
  let index = 0;
  let returnTo = null;

  function show() {
    const item = items[index];
    const media = item.type === "video"
      ? el("video", { src: item.full, poster: item.poster, muted: true, playsInline: true, autoplay: true, loop: true, controls: true })
      : el("img", { src: item.full, alt: item.text ?? "", draggable: false });
    stage.replaceChildren(media);
    caption.textContent = item.text ?? "";
    $("lightbox-index").textContent = `${index + 1} of ${items.length}`;
    const single = items.length < 2;
    $("lightbox-prev").hidden = single;
    $("lightbox-next").hidden = single;
  }

  const step = (d) => {
    index = (index + d + items.length) % items.length;
    show();
    onStep?.(index);
  };
  $("lightbox-prev").addEventListener("click", () => step(-1));
  $("lightbox-next").addEventListener("click", () => step(1));
  $("lightbox-close").addEventListener("click", () => api.close());

  box.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
    // keep tab inside the dialog
    if (e.key === "Tab") {
      const visible = controls.filter((c) => !c.hidden);
      const i = visible.indexOf(document.activeElement);
      const next = e.shiftKey ? (i <= 0 ? visible.length - 1 : i - 1) : (i + 1) % visible.length;
      e.preventDefault();
      visible[next].focus();
    }
  });

  // swipe sideways on touch screens; small or mostly vertical moves are ignored
  let swipe = null;
  stage.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") swipe = { x: e.clientX, y: e.clientY }; });
  stage.addEventListener("pointerup", (e) => {
    if (!swipe || items.length < 2) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  });
  stage.addEventListener("pointercancel", () => { swipe = null; });

  const api = {
    get isOpen() { return !box.hidden; },
    open(list, i, from) {
      items = list;
      index = i;
      returnTo = from;
      show();
      box.hidden = false;
      document.documentElement.classList.add("viewing");
      void box.offsetWidth; // start the fade from transparent
      box.classList.add("on");
      $("lightbox-close").focus({ preventScroll: true });
    },
    close() {
      box.classList.remove("on");
      box.hidden = true;
      stage.replaceChildren(); // stops a playing video and frees the file
      document.documentElement.classList.remove("viewing");
      returnTo?.focus({ preventScroll: true });
    },
  };
  return api;
}
