// Logo R2 v13. Oryginalne pliki Projektanta, skalowane wyłącznie proporcjonalnie.
const asset = (name) => new URL("../icons/" + name, import.meta.url).href;

function image(name, className, alt, width, height) {
  const img = document.createElement("img");
  img.className = className;
  img.src = asset(name);
  img.alt = alt;
  img.width = width;
  img.height = height;
  img.decoding = "async";
  return img;
}

export function createLogo({ horizontal = false } = {}) {
  if (!horizontal) {
    const sign = image("favicon.svg", "logo", "", 120, 120);
    sign.setAttribute("aria-hidden", "true");
    return sign;
  }
  const wrap = document.createElement("span");
  wrap.className = "logo-horizontal";
  wrap.append(
    image("logo-poziome-jasny-v13.svg", "logo logo-light", "ZRM Trener", 538, 160),
    image("logo-poziome-ciemny-v13.svg", "logo logo-dark", "ZRM Trener", 538, 160),
  );
  return wrap;
}
