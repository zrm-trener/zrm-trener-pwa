/* Losowa kolejność odpowiedzi/opcji (Fisher–Yates). Czysty moduł bez DOM — importują go ekrany i testy.
 * Zasada: kolejność na ekranie jest tylko prezentacją. Ocena zawsze idzie po id (albo po obiekcie) opcji, nigdy po indeksie na ekranie. */

/** Opcje, które z natury muszą stać na końcu („żadne z powyższych”, „wszystkie powyższe”) — albo pole pinLast w karcie. */
const PIN_LAST = /(?:^|\s)(?:żadn\p{L}*\s+z\s+powyższych|wszystkie\s+powyższe|wszystkie\s+odpowiedzi|nic\s+z\s+powyższych|żadna\s+z\s+odpowiedzi)(?:\s|[.,;:!?]|$)/iu;

/** Fisher–Yates; zwraca NOWĄ tablicę (wejście bez zmian). rng() ∈ [0, 1); domyślnie Math.random (wołany przy każdym losowaniu, więc podmiana w testach działa). */
export function shuffle(list, rng = () => Math.random()) {
  const a = Array.from(list);
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(rng() * (i + 1));
    if (!(j >= 0)) j = 0; else if (j > i) j = i; // rng zwracający 1 albo śmieci nie wyprowadza poza tablicę
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Czy opcja ma stać na końcu: pole pinLast === true w karcie albo etykieta typu „żadne z powyższych”. */
export const isPinnedLast = (o) => Boolean(o && (o.pinLast === true || (typeof o.label === "string" && PIN_LAST.test(o.label))));

/** Czy lista ma stałą kolejność z karty: pole fixedOrder / optionOrder === "fixed" / shuffleOptions === false na kroku. */
export const hasFixedOrder = (node) => Boolean(node && (node.fixedOrder === true || node.optionOrder === "fixed" || node.shuffleOptions === false));

/** Kolejność do wyświetlenia: losowa, z pominięciem kroków ze stałą kolejnością i z opcjami „przypiętymi na końcu” (zostają na końcu w swojej kolejności). */
export function displayOrder(list, node = null, rng = () => Math.random()) {
  const items = Array.from(list || []);
  if (hasFixedOrder(node)) return items;
  const pinned = items.filter(isPinnedLast);
  return [...shuffle(items.filter((x) => !isPinnedLast(x)), rng), ...pinned];
}

/** Zapamiętuje kolejność na czas jednego wyświetlenia kroku (żeby odświeżenie widoku nie przetasowało przycisków pod palcem). */
export function orderMemo(rng = () => Math.random()) {
  const m = new Map();
  return (key, list, node = null) => { if (!m.has(key)) m.set(key, displayOrder(list, node, rng)); return m.get(key); };
}
