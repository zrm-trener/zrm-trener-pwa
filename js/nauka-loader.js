/** Dodatkowe lekcje dołączane w pamięci. Pliki treści pozostają niezmienione. */
export const ADDITIONAL_LESSONS = [
  {
    pathId: "als",
    lessonId: "l13",
    file: "./content/lekcja-hipotermia-v1.1.json",
    // Wyłączone do decyzji Doktora House'a. Lista wykluczeń House'a dotyczy tylko v3.
    includeInDailyQuiz: false,
  },
];

// Odesłanie z sekcji 1 pliku lekcja-hipotermia-v1.1.md Doktora House'a.
export const LESSON_LINKS = [
  {
    pathId: "als",
    lessonId: "l10",
    sectionHeading: "Hipotermia przypadkowa — zasady < 30°C vs 30–35°C i transport do ECMO",
    targetPathId: "als",
    targetLessonId: "l13",
    before: "Szczegółową klasyfikację (w tym zmodyfikowany system szwajcarski), pomiar temperatury głębokiej, postępowanie w terenie, kryteria transportu do ECLS/HOPE oraz kontekst lawiny i utonięcia omawia osobna lekcja: ",
    link: "Lekcja 13 · Hipotermia przypadkowa: klasyfikacja, postępowanie w terenie i NZK",
    after: ".",
  },
];

export function appendLesson(data, entry, lesson) {
  if (!lesson || lesson.id !== entry.lessonId) throw new Error("Nieprawidłowy identyfikator dodatkowej lekcji: " + entry.file);
  const attach = (p) => {
    if (!p || p.id !== entry.pathId || !Array.isArray(p.lessons)) return p;
    if (p.lessons.some((l) => l && l.id === lesson.id)) return p;
    const lessons = [...p.lessons, lesson];
    const subtitle = p.id === "als" && typeof p.subtitle === "string" && lessons.length === 13
      ? p.subtitle.replace("(12 lekcji)", "(13 lekcji)")
      : p.subtitle;
    return { ...p, lessons, ...(p.subtitle !== undefined ? { subtitle } : {}) };
  };
  return {
    ...data,
    ...(data.highlight ? { highlight: attach(data.highlight) } : {}),
    paths: (data.paths || []).map(attach),
  };
}

export async function loadNauka(loadJSON) {
  const [data, ...extras] = await Promise.all([
    loadJSON("./content/nauka-urazy-v3.json"),
    ...ADDITIONAL_LESSONS.map(async (entry) => {
      try {
        return await loadJSON(entry.file);
      } catch (error) {
        if (error?.code === "UPDATE_REQUIRED") throw error;
        console.warn("Nie udało się wczytać dodatkowej lekcji.", entry.file, error?.message || error);
        return null;
      }
    }),
  ]);
  let out = data;
  ADDITIONAL_LESSONS.forEach((entry, i) => {
    const lesson = extras[i];
    if (lesson && lesson.id === entry.lessonId) out = appendLesson(out, entry, lesson);
  });
  return out;
}

/** Zwraca wyłącznie stałe, publiczne napisy banerów obecne w dodatkowej lekcji. */
export function additionalLessonBanners(lesson) {
  const found = new Set();
  const walk = (v) => {
    if (typeof v === "string") {
      if (v.includes("Treść do weryfikacji")) found.add("Treść do weryfikacji");
      if (v.includes("DO WERYFIKACJI MEDYCZNEJ")) found.add("DO WERYFIKACJI MEDYCZNEJ");
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(lesson);
  return [...found];
}
