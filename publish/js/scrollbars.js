(function () {
  var HIDE_MS = 1000;

  function isScrollable(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el === document.body || el === document.documentElement) return true;
    var s = getComputedStyle(el);
    var oy = s.overflowY;
    var ox = s.overflowX;
    var o = s.overflow;
    return /auto|scroll|overlay/.test(o + oy + ox);
  }

  function onScroll(e) {
    var el = e.target;
    if (!isScrollable(el)) return;
    el.classList.add('is-scrolling');
    if (el._vsScrollHide) clearTimeout(el._vsScrollHide);
    el._vsScrollHide = setTimeout(function () {
      el.classList.remove('is-scrolling');
    }, HIDE_MS);
  }

  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
})();
