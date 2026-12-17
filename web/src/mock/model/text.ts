// Invented Latvian text: lesson topics, homework (plain, long, links, rich HTML), attachment names.
import type { Rng } from "../rand";

export const LONG_URL = "https://example.org/macibu-materiali/2026-2027/10b/dabaszinatnes/fizika/ricibas-lauks/darba-lapa-nr-14-uzdevumi-ar-atrisinajumiem-un-paskaidrojumiem-pilna-versija?sesija=abcdefghijklmnopqrstuvwxyz0123456789&lapa=3#uzdevums-12";
export const LONG_WORD = "Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen_Elektroenerģētikasuzņēmumuapvienībasdarbinieku";

const TOPICS = [
  "Atkārtojums", "Jauna tēma: ievads", "Praktiskais darbs", "Patstāvīgais darbs grupās", "Ceļš uz skolu. Valodas lietojums",
  "Funkciju grafiki un īpašības", "Šūnu uzbūve un mikroskopēšana", "Pasaules okeāns un tā resursi", "Latvijas brīvības cīņas",
  "Kvadrātvienādojumi", "Ķīmiskās reakcijas ātrums", "Ņūtona likumi: uzdevumu risināšana", "Klausīšanās un runāšana: dialogs",
  "Rakstīšana: argumentēts eseja", "Cikli un nosacījumi programmā", "Mūzikas vēsture: baroks", "Akvareļa tehnika, ēnas un gaisma",
  "Stafetes un komandu spēles", "Ugunsdrošība un pirmā palīdzība", "Projekta darba aizstāvēšana", "Ģenētikas pamati: krustošanas uzdevumi",
  "Rūpniecība un enerģētika Latvijā", "Šūnas dalīšanās: mitoze un mejoze",
];
const LONG_TOPIC = "Ievads komplekso skaitļu teorijā: algebriskā, trigonometriskā un eksponenciālā forma; darbības ar komplekso skaitļu pāriem, Moivra formula un praktiski pielietojumi elektrotehnikā (turpinājums nākamajā nodarbībā, ja pietiks laika)";

export function topic(r: Rng): string {
  if (r.chance(0.07)) return `<p>${LONG_TOPIC}</p>`;
  const t = r.pick(TOPICS);
  if (r.chance(0.2)) return `<p>${t}</p><p>SR - ${r.pick(["Pārzina pamatjēdzienus", "Prot pielietot formulas", "Spēj pamatot savu viedokli"])}</p>`;
  return `<p>${t}</p>`;
}

const LOREM = [
  "Izlasīt mācību grāmatas 3. nodaļu un pierakstīt kladē galvenos jēdzienus ar paskaidrojumiem pašu vārdiem.",
  "Atrisināt uzdevumus no darba lapas, rūpīgi uzrakstot atrisinājuma gaitu. Atbildes jāsalīdzina ar nodaļas beigās dotajām.",
  "Sagatavoties kontroldarbam: jāatkārto visi šī semestra likumi, definīcijas un formulas, kā arī jāatrisina vismaz 10 uzdevumi.",
  "Sagatavot īsu mutisku ziņojumu (2–3 minūtes) par izvēlēto tēmu; ziņojumā jāizmanto vismaz divi uzticami avoti.",
  "Pabeigt klasē iesākto praktisko darbu un iesniegt pārskatu elektroniski līdz nākamās nedēļas pirmdienai.",
];

const LONG_PARAS = [
  "Šajā mājasdarbā jāapkopo viss, kas apgūts pēdējo trīs nedēļu laikā. Sāc ar teorijas atkārtošanu: pārlasi pierakstus kladē, mācību grāmatas attiecīgās nodaļas un klasē izdalītās darba lapas. Ja kāds jēdziens joprojām nav skaidrs, pieraksti jautājumu un uzdod to nākamajā stundā vai uzraksti skolotājai e-pastā.",
  "Otrajā daļā jāveic praktiski uzdevumi. Katram uzdevumam jāuzraksta dotie lielumi, risinājuma gaita un atbilde ar mērvienībām. Uzdevumi, kuros nav atrisinājuma gaitas, netiks vērtēti, pat ja gala atbilde ir pareiza. Īpašu uzmanību pievērs 7., 11. un 14. uzdevumam, jo līdzīgi uzdevumi būs arī pārbaudes darbā.",
  "Trešajā daļā jāsagatavo īss pārskats (ne vairāk kā viena A4 lapa) par to, kā iegūtās zināšanas var izmantot ikdienā. Pārskatā jābūt ievadam, trīs galvenajiem secinājumiem un noslēgumam. Pārskatu var rakstīt ar roku vai datorā; abos gadījumos tam jābūt skaidri salasāmam un sakārtotam.",
  "Darbu iesniedz drukātā veidā vai kā PDF failu mācību platformā. Kavētie termiņi tiek vērtēti ar zemāku atzīmi, izņemot gadījumus, kad ir saņemts attaisnojums. Ja rodas tehniskas problēmas ar augšupielādi, sazinies ar skolotāju pirms termiņa beigām, nevis pēc tā.",
];

export function homework(r: Rng, i: number): string {
  const v = r.int(0, 9);
  if (v <= 2) return `<p>${r.pick(LOREM)}</p>`;
  if (v === 3) return `<p>${r.pick(["Mācību grāmata, 56. lpp., 3.–7. uzdevums.", "Iemācīties no galvas.", "Nav uzdots."])}</p>`;
  if (v === 4) return LONG_PARAS.map((p) => `<p>${p}</p>`).join("") + `<p>${LONG_PARAS[0]}</p>`;
  if (v === 5) return `<p>Materiāli nodarbībai: <a href="${LONG_URL}" target="_blank">${LONG_URL}</a></p><p>Papildu video: <a href="https://example.org/video/${i}" target="_blank">https://example.org/video/${i}</a></p>`;
  if (v === 6) return `<p><b>Obligāti:</b></p><ol><li>Izlasīt tekstu un atbildēt uz jautājumiem <i>rakstiski</i>.</li><li>Sagatavot <u>vārdu kartītes</u> ar jaunajiem jēdzieniem.</li><li>Atrisināt uzdevumus: x² − 5x + 6 = 0; 2x + 3 ≤ 11; H₂O + CO₂ → H₂CO₃</li></ol><p><b>Papildus (nav obligāti):</b></p><ul><li>Noskatīties video un uzrakstīt trīs jautājumus.</li><li>Atrast piemēru ikdienā.</li></ul><blockquote>Atgādinājums: kladei jābūt paņemtai līdzi katru stundu!</blockquote>`;
  if (v === 7) return `<p>Tabula atzīmju uzlabošanai:</p><table border="1"><tbody><tr><th>Uzdevums</th><th>Punkti</th><th>Termiņš</th></tr><tr><td>Teorijas jautājumi</td><td>10</td><td>Otrdiena</td></tr><tr><td>Praktiskais darbs ar ļoti garu nosaukumu, kas neietilpst šaurā kolonnā</td><td>20</td><td>Ceturtdiena</td></tr></tbody></table>`;
  if (v === 8) return `<p>Garie vārdi un virknes: ${LONG_WORD}</p><p>${LONG_URL}</p>`;
  return `<p>${r.pick(LOREM)}</p><p>${r.pick(LOREM)}</p><p><strong>Svarīgi!</strong> Neaizmirsti paņemt līdzi zīmuli, lineālu un kalkulatoru.</p>`;
}

export type FileKind = "pdf" | "docx" | "png" | "txt" | "xlsx" | "pptx" | "zip";
export const FILE_KINDS: FileKind[] = ["pdf", "docx", "png", "txt", "xlsx", "pptx", "zip"];

const BASENAMES = [
  "Darba lapa", "Uzdevumi", "Prezentācija", "Piezīmes", "Kontroldarba paraugs", "Atbildes",
  "Pārbaudes_darba_sagatavošanās_materiāli_ar_papildu_uzdevumiem_un_atrisinājumiem_2026_2027_mācību_gads_FINAL_v3_labotā_versija",
  "OL 3_3_1_ZINĀTNISKĀS VAL _ST",
];

/** A deterministic attachment; `id` carries its kind so the download handler can generate a matching file. */
export function attachment(r: Rng, seed: number, kind?: FileKind) {
  const k = kind ?? r.pick(FILE_KINDS);
  const base = r.pick(BASENAMES);
  return { id: attachmentId(seed, k), name: `${base}.${k}`, sizeInBytes: r.pick([1_200, 13_986, 48_220, 380_114, 2_411_000, 9_800_000]) };
}

const KIND_HEX = Object.fromEntries(FILE_KINDS.map((k, i) => [k, i.toString(16).padStart(2, "0")])) as Record<FileKind, string>;

export function attachmentId(seed: number, kind: FileKind): string {
  const h = (seed >>> 0).toString(16).padStart(8, "0");
  return `${h}-0000-4000-8000-0000000000${KIND_HEX[kind]}`;
}

export function kindFromId(id: string): FileKind {
  const n = parseInt(id.slice(-2), 16);
  return FILE_KINDS[n] ?? "txt";
}
