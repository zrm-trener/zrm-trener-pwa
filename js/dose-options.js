/** Lista kontrolna leków w omówieniu. Pola groups[].doseOptions z JSON-a karty mają pierwszeństwo przed tą tabelą. */
/** Klucz: "<id scenariusza>|<id kroku>|<id grupy>". option: null = lek bez podkroku dawki, zaliczany samym wyborem. */
export const DOSE_OPTIONS = Object.freeze({
  // K01 (01-nzk-vf-v2.9.json), krok-6, scenarios/01-nzk-vf-v2.9.json → reviewNote; tresci-medyczne/karty/01-nzk-vf-v2.10.md:303
  // krok krok-6, punkt „Leki resuscytacyjne i presyjne” → lp-adrenalina: adr-1mg-iv
  "nzk-vf-01|krok-6|resuscytacyjne": Object.freeze([{ item: "lp-adrenalina", option: "adr-1mg-iv" }]),
  // K01 (01-nzk-vf-v2.9.json), krok-6, scenarios/01-nzk-vf-v2.9.json → reviewNote; tresci-medyczne/karty/01-nzk-vf-v2.10.md:304
  // krok krok-6, punkt „Leki antyarytmiczne” → lp-amiodaron: amio-300-iv
  "nzk-vf-01|krok-6|antyarytmiczne": Object.freeze([{ item: "lp-amiodaron", option: "amio-300-iv" }]),
  // K02 (02-anafilaksja-v2.10.json), krok-3, scenarios/02-anafilaksja-v2.10.json → reviewNote; tresci-medyczne/karty/02-anafilaksja-v2.11.md:310
  // krok krok-3, punkt „Lek pierwszego rzutu w anafilaksji (adrenalina domięśniowo)” → lp-14: d1
  "anafilaksja-01|krok-3|pierwszy-rzut": Object.freeze([{ item: "lp-14", option: "d1" }]),
  // K02 (02-anafilaksja-v2.10.json), krok-5, scenarios/02-anafilaksja-v2.10.json → reviewNote; tresci-medyczne/karty/02-anafilaksja-v2.11.md:311
  // krok krok-5, punkt „Powtórzenie adrenaliny domięśniowo po 5 min” → lp-14-2: e1
  "anafilaksja-01|krok-5|adrenalina-2": Object.freeze([{ item: "lp-14-2", option: "e1" }]),
  // K02 (02-anafilaksja-v2.10.json), krok-5, scenarios/02-anafilaksja-v2.10.json → reviewNote; tresci-medyczne/karty/02-anafilaksja-v2.11.md:312
  // krok krok-5, punkt „Szybki bolus krystaloidu dożylnie” → lp-36: f1; lp-43: r1
  "anafilaksja-01|krok-5|plynoterapia": Object.freeze([{ item: "lp-36", option: "f1" }, { item: "lp-43", option: "r1" }]),
  // K02 (02-anafilaksja-v2.10.json), krok-5, scenarios/02-anafilaksja-v2.10.json → reviewNote; tresci-medyczne/karty/02-anafilaksja-v2.11.md:313
  // krok krok-5, punkt „Opcjonalnie: rozkurcz oskrzeli (salbutamol w nebulizacji przy utrzymujących się świstach)” → lp-42n-2: s1
  "anafilaksja-01|krok-5|oskrzela": Object.freeze([{ item: "lp-42n-2", option: "s1" }]),
  // K03 (03-hipoglikemia-v2.9.json), krok-3, scenarios/03-hipoglikemia-v2.9.json → reviewNote; tresci-medyczne/karty/03-hipoglikemia-v2.10.md:340
  // krok krok-3, punkt „Glukoza 20% dożylnie” → lp-21: g1
  "hipoglikemia-01|krok-3|glukoza-iv": Object.freeze([{ item: "lp-21", option: "g1" }]),
  // K03 (03-hipoglikemia-v2.9.json), krok-3v, scenarios/03-hipoglikemia-v2.9.json → reviewNote; tresci-medyczne/karty/03-hipoglikemia-v2.10.md:341
  // krok krok-3v, punkt „Glukagon domięśniowo” → lp-19v: k1
  "hipoglikemia-01|krok-3v|glukagon": Object.freeze([{ item: "lp-19v", option: "k1" }]),
  // K03 (03-hipoglikemia-v2.9.json), krok-5, scenarios/03-hipoglikemia-v2.9.json → reviewNote; tresci-medyczne/karty/03-hipoglikemia-v2.10.md:342
  // krok krok-5, punkt „Węglowodany doustnie po pełnym odzyskaniu przytomności” → weglowodany-po: w1
  "hipoglikemia-01|krok-5|weglowodany": Object.freeze([{ item: "weglowodany-po", option: "w1" }]),
  // K03 (03-hipoglikemia-v2.9.json), krok-5v, scenarios/03-hipoglikemia-v2.9.json → reviewNote; tresci-medyczne/karty/03-hipoglikemia-v2.10.md:343
  // krok krok-5v, punkt „Glukoza 20% dożylnie przy utrzymującej się hipoglikemii” → lp-21-2: h1
  "hipoglikemia-01|krok-5v|glukoza-2": Object.freeze([{ item: "lp-21-2", option: "h1" }]),
  // K04 (04-stemi-dolny-v2.9.json), krok-5, scenarios/04-stemi-dolny-v2.9.json → reviewNote; tresci-medyczne/karty/04-stemi-dolny-v2.10.md:668
  // krok krok-5, punkt „Lek przeciwpłytkowy pierwszego rzutu (kwas acetylosalicylowy p.o.)” → lp-01: d1
  "stemi-dolny-01|krok-5|przeciwplytkowy": Object.freeze([{ item: "lp-01", option: "d1" }]),
  // K04 (04-stemi-dolny-v2.9.json), krok-7, scenarios/04-stemi-dolny-v2.9.json → reviewNote; tresci-medyczne/karty/04-stemi-dolny-v2.10.md:669
  // krok krok-7, punkt „Ostrożny bolus izotonicznego krystaloidu dożylnie (250 ml)” → lp-36: d1; lp-43: d1
  "stemi-dolny-01|krok-7|plynoterapia": Object.freeze([{ item: "lp-36", option: "d1" }, { item: "lp-43", option: "d1" }]),
  // K04 (04-stemi-dolny-v2.9.json), krok-7, scenarios/04-stemi-dolny-v2.9.json → reviewNote; tresci-medyczne/karty/04-stemi-dolny-v2.10.md:670
  // krok krok-7, punkt „Miareczkowana analgezja opioidowa dożylnie (morfiny siarczan lub fentanyl)” → lp-34: d1; lp-15: d1
  "stemi-dolny-01|krok-7|analgezja": Object.freeze([{ item: "lp-34", option: "d1" }, { item: "lp-15", option: "d1" }]),
  // K05 (05-stan-padaczkowy-v2.9.json), krok-3, scenarios/05-stan-padaczkowy-v2.9.json → reviewNote; tresci-medyczne/karty/05-stan-padaczkowy-v2.11.md:328
  // krok krok-3, punkt „Benzodiazepina dożylnie (diazepam 5–10 mg i.v. powoli)” → lp-12: d1
  "stan-padaczkowy-01|krok-3|benzo-iv": Object.freeze([{ item: "lp-12", option: "d1" }]),
  // K05 (05-stan-padaczkowy-v2.9.json), krok-3v, scenarios/05-stan-padaczkowy-v2.9.json → reviewNote; tresci-medyczne/karty/05-stan-padaczkowy-v2.11.md:329
  // krok krok-3v, punkt „Benzodiazepina drogą alternatywną (midazolam 10 mg i.m. albo donosowo przez atomizer MAD)” → lp-33v: m1; lp-33n: n1
  "stan-padaczkowy-01|krok-3v|benzo-alt": Object.freeze([{ item: "lp-33v", option: "m1" }, { item: "lp-33n", option: "n1" }]),
  // K05 (05-stan-padaczkowy-v2.9.json), krok-5v, scenarios/05-stan-padaczkowy-v2.9.json → reviewNote; tresci-medyczne/karty/05-stan-padaczkowy-v2.11.md:330
  // krok krok-5v, punkt „Druga dawka benzodiazepiny (midazolam 10 mg i.m. albo donosowo przez atomizer MAD)” → lp-33v2: s1; lp-33n2: t1
  "stan-padaczkowy-01|krok-5v|benzo-2": Object.freeze([{ item: "lp-33v2", option: "s1" }, { item: "lp-33n2", option: "t1" }]),
  // K06 (06-pediatria-nzk-vf-v2.9.json), krok-6, scenarios/06-pediatria-nzk-vf-v2.9.json → reviewNote; tresci-medyczne/karty/06-pediatria-nzk-vf-v2.10.md:293
  // krok krok-6, punkt „Leki resuscytacyjne” → lp-adrenalina: adr-02-io
  "pediatria-nzk-vf-01|krok-6|resuscytacyjne": Object.freeze([{ item: "lp-adrenalina", option: "adr-02-io" }]),
  // K06 (06-pediatria-nzk-vf-v2.9.json), krok-6, scenarios/06-pediatria-nzk-vf-v2.9.json → reviewNote; tresci-medyczne/karty/06-pediatria-nzk-vf-v2.10.md:294
  // krok krok-6, punkt „Leki antyarytmiczne” → lp-amiodaron: amio-100-io
  "pediatria-nzk-vf-01|krok-6|antyarytmiczne": Object.freeze([{ item: "lp-amiodaron", option: "amio-100-io" }]),
  // K07 (07-wstrzas-krwotoczny-v2.9.json), krok-3, scenarios/07-wstrzas-krwotoczny-v2.9.json → reviewNote; tresci-medyczne/karty/07-wstrzas-krwotoczny-v2.11.md:287
  // krok krok-3, punkt „Kwas traneksamowy 1 g dożylnie w ciągu 10 minut” → lp-46a: t1
  "wstrzas-krwotoczny-01|krok-3|txa": Object.freeze([{ item: "lp-46a", option: "t1" }]),
  // K07 (07-wstrzas-krwotoczny-v2.9.json), krok-5, scenarios/07-wstrzas-krwotoczny-v2.9.json → reviewNote; tresci-medyczne/karty/07-wstrzas-krwotoczny-v2.11.md:288
  // krok krok-5, punkt „Ostrożny bolus krystaloidu 250 ml z ponowną oceną” → lp-36: f1; lp-43: f1; lp-40: f1
  "wstrzas-krwotoczny-01|krok-5|krystaloid": Object.freeze([{ item: "lp-36", option: "f1" }, { item: "lp-43", option: "f1" }, { item: "lp-40", option: "f1" }]),
  // K07 (07-wstrzas-krwotoczny-v2.9.json), krok-7, scenarios/07-wstrzas-krwotoczny-v2.9.json → reviewNote; tresci-medyczne/karty/07-wstrzas-krwotoczny-v2.11.md:289
  // krok krok-7, punkt „Miareczkowany opioid dożylnie (fentanyl 50 µg lub morfina 2–4 mg)” → lp-15: a1; lp-34: m1
  "wstrzas-krwotoczny-01|krok-7|opioid": Object.freeze([{ item: "lp-15", option: "a1" }, { item: "lp-34", option: "m1" }]),
  // K08 (08-przedawkowanie-opioidow-v2.9.json), krok-5, scenarios/08-przedawkowanie-opioidow-v2.9.json → reviewNote; tresci-medyczne/karty/08-przedawkowanie-opioidow-v2.11.md:303
  // krok krok-5, punkt „Antidotum w zatruciu opioidami (nalokson miareczkowany dożylnie)” → lp-35: d1
  "opioidy-01|krok-5|antidotum": Object.freeze([{ item: "lp-35", option: "d1" }]),
  // K08 (08-przedawkowanie-opioidow-v2.9.json), krok-5v, scenarios/08-przedawkowanie-opioidow-v2.9.json → reviewNote; tresci-medyczne/karty/08-przedawkowanie-opioidow-v2.11.md:304
  // krok krok-5v, punkt „Antidotum drogą alternatywną (nalokson domięśniowo albo donosowo przez atomizer MAD)” → lp-35v: m1; lp-35n: n1
  "opioidy-01|krok-5v|antidotum-alt": Object.freeze([{ item: "lp-35v", option: "m1" }, { item: "lp-35n", option: "n1" }]),
  // K08 (08-przedawkowanie-opioidow-v2.9.json), krok-5bv, scenarios/08-przedawkowanie-opioidow-v2.9.json → reviewNote; tresci-medyczne/karty/08-przedawkowanie-opioidow-v2.11.md:305
  // krok krok-5bv, punkt „Antidotum drogą alternatywną (nalokson domięśniowo albo donosowo przez atomizer MAD)” → lp-35v: m1; lp-35n: n1
  "opioidy-01|krok-5bv|antidotum-alt": Object.freeze([{ item: "lp-35v", option: "m1" }, { item: "lp-35n", option: "n1" }]),
  // K09 (09-zaostrzenie-pochp-v5.18.json), krok-3, scenarios/09-zaostrzenie-pochp-v5.18.json → reviewNote; tresci-medyczne/karty/09-zaostrzenie-pochp-v5.20.md:1563
  // krok krok-3, punkt „Lek rozszerzający oskrzela (salbutamol w nebulizacji)” → lp-42n: d1 albo d2
  "pochp-01|krok-3|rozszerzajace": Object.freeze([{ item: "lp-42n", option: "d1" }, { item: "lp-42n", option: "d2" }]),
  // K09 (09-zaostrzenie-pochp-v5.18.json), krok-3, scenarios/09-zaostrzenie-pochp-v5.18.json → reviewNote; tresci-medyczne/karty/09-zaostrzenie-pochp-v5.20.md:1564
  // krok krok-3, punkt „Glikokortykosteroid (hydrokortyzon, deksametazon; budezonid w nebulizacji – alternatywa wg GOLD)” → lp-06 (bez podkroku dawki); lp-11: e1; lp-23: h1
  "pochp-01|krok-3|przeciwzapalne": Object.freeze([{ item: "lp-06", option: null }, { item: "lp-11", option: "e1" }, { item: "lp-23", option: "h1" }]),
  // K09 (09-zaostrzenie-pochp-v5.18.json), krok-3, scenarios/09-zaostrzenie-pochp-v5.18.json → reviewNote; tresci-medyczne/karty/09-zaostrzenie-pochp-v5.20.md:1565
  // krok krok-3, punkt „Siarczan magnezu (opcjonalny)” → lp-28: m1
  "pochp-01|krok-3|magnez": Object.freeze([{ item: "lp-28", option: "m1" }]),
  // K10 (10-kolka-nerkowa-v2.13.json), krok-2, scenarios/10-kolka-nerkowa-v2.13.json → reviewNote; tresci-medyczne/karty/10-kolka-nerkowa-v2.15.md:1587
  // krok krok-2, punkt „NLPZ (ketoprofen) – leczenie pierwszego wyboru bólu” → lp-26: d1 albo d2
  "kolka-01|krok-2|nlpz": Object.freeze([{ item: "lp-26", option: "d1" }, { item: "lp-26", option: "d2" }]),
  // K10 (10-kolka-nerkowa-v2.13.json), krok-2, scenarios/10-kolka-nerkowa-v2.13.json → reviewNote; tresci-medyczne/karty/10-kolka-nerkowa-v2.15.md:1588
  // krok krok-2, punkt „Lek rozkurczowy (drotaweryna) – praktyka zespołu” → lp-13: d1 albo d2
  "kolka-01|krok-2|spazmolityk": Object.freeze([{ item: "lp-13", option: "d1" }, { item: "lp-13", option: "d2" }]),
  // K10 (10-kolka-nerkowa-v2.13.json), krok-2, scenarios/10-kolka-nerkowa-v2.13.json → reviewNote; tresci-medyczne/karty/10-kolka-nerkowa-v2.15.md:1589
  // krok krok-2, punkt „Lidokaina do worka – praktyka zespołu (nieobowiązkowa)” → lp-27: d1
  "kolka-01|krok-2|dodatek": Object.freeze([{ item: "lp-27", option: "d1" }]),
  // K10 (10-kolka-nerkowa-v2.13.json), krok-2, scenarios/10-kolka-nerkowa-v2.13.json → reviewNote; tresci-medyczne/karty/10-kolka-nerkowa-v2.15.md:1590
  // krok krok-2, punkt „Paracetamol – osobna butelka (nieobowiązkowy)” → lp-39: d1
  "kolka-01|krok-2|dodatkowy": Object.freeze([{ item: "lp-39", option: "d1" }]),
  // K12 (12-triage-zdarzenie-masowe-v1.9.json), krok-3, scenarios/12-triage-zdarzenie-masowe-v1.9.json → reviewNote; tresci-medyczne/karty/12-triage-zdarzenie-masowe-v1.11.md:262
  // krok krok-3, punkt „Lek przeciwfibrynolityczny (kwas traneksamowy)” → lp-47: txa1
  "triage-masowe-01|krok-3|przeciwkrwotoczne": Object.freeze([{ item: "lp-47", option: "txa1" }]),
  // K12 (12-triage-zdarzenie-masowe-v1.9.json), krok-3, scenarios/12-triage-zdarzenie-masowe-v1.9.json → reviewNote; tresci-medyczne/karty/12-triage-zdarzenie-masowe-v1.11.md:263
  // krok krok-3, punkt „Ogrzany krystaloid zbilansowany (hipotensja permisywna)” → lp-43: plyn1; lp-40: pwe1
  "triage-masowe-01|krok-3|plynoterapia": Object.freeze([{ item: "lp-43", option: "plyn1" }, { item: "lp-40", option: "pwe1" }]),
  // K12 (12-triage-zdarzenie-masowe-v1.9.json), krok-3, scenarios/12-triage-zdarzenie-masowe-v1.9.json → reviewNote; tresci-medyczne/karty/12-triage-zdarzenie-masowe-v1.11.md:264
  // krok krok-3, punkt „Analgezja opioidowa w ciężkim bólu urazowym (fentanyl lub siarczan morfiny)” → lp-15: fen1; lp-33: mor1
  "triage-masowe-01|krok-3|analgezja": Object.freeze([{ item: "lp-15", option: "fen1" }, { item: "lp-33", option: "mor1" }]),
});
