// Wspólna kontrola: jeden tytuł i jeden widoczny baner w sekcji z osadzoną grafiką.
const CONFIG = {
  trauma: {
    image: "trauma-schema-image",
    title: "Schemat badania pacjenta po urazie",
    titles: ["Schemat badania pacjenta po urazie"],
    viewBox: "0 111 360 2347",
    first: "Czerwone flagi — szczegóły w opisie etapu",
  },
  ecls: {
    image: "ecls-image",
    title: "Decyzja transportowa ZRM w hipotermii (ERC 2025) — oznaki życia, wyjątki i NZK",
    titles: ["Decyzja transportowa ZRM w hipotermii", "Decyzja transportowa ZRM w hipotermii (ERC 2025) — oznaki życia, wyjątki i NZK"],
    viewBox: "0 193 360 2481",
    first: "Podejrzenie hipotermii (<35°C lub zimny w dotyku)",
  },
  nines: {
    image: "lesson-illustration-image",
    title: "Ocena rozległości i głębokości oparzeń — reguła dziewiątek i dłoń pacjenta",
    titles: ["Reguła dziewiątek", "Ocena rozległości i głębokości oparzeń — reguła dziewiątek i dłoń pacjenta"],
    viewBox: "0 84 360 1487",
    first: "Głowa z szyją i kończyny:",
  },
};

export async function checkSingleHeader(page, check, kind, tag) {
  const cfg = CONFIG[kind];
  const d = await page.evaluate((cfg) => {
    const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();
    const svg = document.querySelector('[data-testid="' + cfg.image + '"]');
    const section = svg?.closest("section");
    if (!svg || !section) return null;
    const sr = svg.getBoundingClientRect();

    function visible(el) {
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
      if (el.closest(".sr-only, title, desc")) return false;
      for (let n = el.parentElement; n && n !== section; n = n.parentElement) {
        if (n.tagName === "DETAILS" && !n.open) {
          const summary = [...n.children].find((c) => c.tagName === "SUMMARY");
          if (!summary || !summary.contains(el)) return false;
        }
      }
      if (el.tagName === "DETAILS") return false;
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) return false;
      if (svg.contains(el) && el !== svg) {
        return r.bottom > sr.top + 0.5 && r.top < sr.bottom - 0.5 && r.right > sr.left && r.left < sr.right;
      }
      return true;
    }

    const texts = [];
    for (const el of svg.querySelectorAll("text")) if (visible(el)) texts.push({ el, text: norm(el.textContent) });
    for (const el of section.querySelectorAll("h1,h2,h3,h4,p,figcaption,li,summary,td,th,dt,dd")) {
      if (!svg.contains(el) && visible(el)) texts.push({ el, text: norm(el.textContent) });
    }

    // Baner to osobny komunikat. Wzmianka na końcu cytowania źródła nie jest banerem.
    const banners = texts.filter(({ el, text }) =>
      el.matches('.lesson-review, [role="note"]') && /Treść do weryfikacji|DO WERYFIKACJI MEDYCZNEJ/i.test(text)
      || /^Treść do weryfikacji|^DO WERYFIKACJI MEDYCZNEJ/i.test(text)
      || /Treść do weryfikacji\s*·|DO WERYFIKACJI MEDYCZNEJ/i.test(text));
    const titles = texts.filter(({ el, text }) =>
      cfg.titles.includes(text) || (!svg.contains(el) && /^H[12]$/.test(el.tagName)));

    const b = banners[0]?.el;
    const br = b?.getBoundingClientRect();
    const heading = [...section.querySelectorAll("h2")].find(visible);
    const hr = heading?.getBoundingClientRect();
    const bs = b ? getComputedStyle(b) : null;
    const [, , vw, vh] = (svg.getAttribute("viewBox") || "0 0 0 0").split(/\s+/).map(Number);
    const partial = [...svg.querySelectorAll("text")].filter((el) => {
      const r = el.getBoundingClientRect();
      return (r.top < sr.top - 0.5 && r.bottom > sr.top + 0.5) || (r.top < sr.bottom - 0.5 && r.bottom > sr.bottom + 0.5);
    }).map((el) => norm(el.textContent));

    return {
      tag: svg.tagName.toLowerCase(),
      banners: banners.map((x) => x.text),
      titles: titles.map((x) => x.text),
      titleInHtml: !!heading && heading === titles[0]?.el,
      bannerInHtml: !!b && !svg.contains(b),
      bannerVisible: !!b && visible(b) && Number(bs.opacity) > 0 && bs.color !== "transparent"
        && br.left >= -1 && br.right <= innerWidth + 1 && b.scrollWidth <= b.clientWidth + 2,
      above: !!br && br.bottom <= sr.top + 1 && !!hr && hr.bottom <= sr.top + 1,
      viewBox: svg.getAttribute("viewBox"),
      proportional: Math.abs(sr.width / sr.height - vw / vh) < 0.002,
      firstVisible: texts.some(({ el, text }) => svg.contains(el) && text === cfg.first),
      partial,
      theme: svg.getAttribute("data-theme"),
      app: document.documentElement.dataset.mode,
      overflow: svg.style.overflow || getComputedStyle(svg).overflow,
    };
  }, cfg);

  const detail = JSON.stringify(d);
  check(tag + " jeden widoczny baner w sekcji", !!d && d.banners.length === 1, detail);
  check(tag + " jeden widoczny tytuł w sekcji", !!d && d.titles.length === 1 && d.titles[0] === cfg.title && d.titleInHtml, detail);
  check(tag + " baner widoczny nad grafiką", !!d && d.bannerInHtml && d.bannerVisible && d.above, detail);
  check(tag + " grafika przycięta, proporcjonalna, w motywie aplikacji", !!d && d.tag === "svg" && d.viewBox === cfg.viewBox
    && d.proportional && d.firstVisible && d.partial.length === 0 && d.theme === d.app && d.overflow === "hidden", detail);
}
