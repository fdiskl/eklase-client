// The privacy policy (/privatums) and the terms of use (/noteikumi). App shows them before the sign-in check, so anyone
// can read them, signed in or not. Keep the policy true to the code: when what is stored changes (migrations/,
// functions/api/prefs.ts KEYS, src/lib/privacy.ts), change the text and EFFECTIVE with it.
import { ArrowLeft } from "lucide-react";
import { useEffect, type MouseEvent, type ReactNode } from "react";
import { contactUrl } from "../lib/config";
import { isLegalPath, PRIVACY, TERMS } from "./legalLinks";
import { APP_NAME, BrandMark } from "./Shell";

const EFFECTIVE = "2027. gada 2. janvāra";
const REPO = "https://github.com/fdiskl/eklase-client";

const ext = (href: string, text: ReactNode) => (
  <a href={href} target="_blank" rel="noreferrer" className="font-medium text-primary underline-offset-4 hover:underline">
    {text}
  </a>
);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-[length:var(--t-lg)]">{title}</h2>
      {children}
    </section>
  );
}

const List = ({ children }: { children: ReactNode }) => <ul className="grid list-disc gap-2 pl-5 marker:text-muted-foreground">{children}</ul>;

function Contact() {
  const url = contactUrl();
  const github = url.startsWith("https://github.com/");
  return (
    <p>
      Jautājumus raksti šeit: {ext(url, github ? "GitHub issues" : url.replace(/^https?:\/\//, ""))}.
      {github && " Tie ir publiski, tāpēc neraksti tur savu lietotājvārdu, personas kodu vai citus personas datus."}
    </p>
  );
}

function Privacy() {
  return (
    <>
      <p className="text-lg">
        {APP_NAME} ir neoficiāls E-klases klients. Šeit aprakstīts, kādus datus lietotne apstrādā, kur tie glabājas un kā tos izdzēst. Īsumā: parole
        netiek saglabāta, atzīmes un vēstules serverī netiek glabātas, un servera datubāzē kaut kas nonāk tikai tad, ja tu to atļauj.
      </p>

      <Section title="Kas atbild par datiem">
        <p>
          {APP_NAME} ir atvērtā koda projekts ({ext(REPO, "pirmkods GitHub")}), un par šo vietni atbild tā uzturētāji. Ar E-klasi un tās uzturētājiem
          lietotne nav saistīta.
        </p>
        <Contact />
        <p>Ja lietotni piedāvā kāda cita vietne (kāds to uzstādījis savā serverī), par datiem tur atbild tās uzturētājs.</p>
      </Section>

      <Section title="Pieslēgšanās">
        <List>
          <li>Lietotājvārdu un paroli serveris uzreiz nosūta uz auth.e-klase.lv, lai saņemtu sesiju. Tie netiek saglabāti ne serverī, ne žurnālos, ne tavā ierīcē.</li>
          <li>
            E-klases sesija glabājas sīkdatnēs, ko lapas skripti nevar nolasīt. Atjaunošanas sīkdatne ir derīga līdz 30 dienām. Izrakstoties tā tiek atsaukta arī
            E-klasē.
          </li>
          <li>
            Vēl viena sīkdatne satur kodu, kas atvasināts no tava E-klases konta identifikatora ar slepenu atslēgu. Pēc tā serveris atpazīst tavus iestatījumus. No
            koda nevar uzzināt tavu vārdu vai lietotājvārdu. Sīkdatne ir derīga līdz 400 dienām, un izrakstoties to izdzēš.
          </li>
        </List>
      </Section>

      <Section title="Dati no E-klases">
        <p>
          Atzīmes, stundas, mājasdarbi, kavējumi, vēstules un faili nonāk tavā ierīcē caur {APP_NAME}s serveri. Serveris tos nesaglabā. Vienīgais izņēmums ir
          anonīmie klases vidējie, ja tos atļauj (skat. zemāk). Lai lapas atvērtos ātrāk, šie dati glabājas tavas ierīces pārlūkā. Kad izrakstās vai sesija beidzas,
          tie tiek izdzēsti.
        </p>
      </Section>

      <Section title="Tavā ierīcē">
        <p>
          Iestatījumi, piezīmes, darāmie darbi, sākumlapas izkārtojums un viss pārējais, ko pievieno lietotnē, pēc noklusējuma glabājas tikai šajā ierīcē. Tur glabājas
          arī tava izvēle par datubāzi. Izrakstoties šie dati paliek ierīcē, bet citam kontam tie nav redzami. Tos var izdzēst, notīrot pārlūka datus šai vietnei. Arī
          lietotnes faili glabājas ierīcē, lai tā atvērtos bez gaidīšanas.
        </p>
      </Section>

      <Section title="Servera datubāzē, tikai ar tavu atļauju">
        <p>
          Pirmo reizi pieslēdzoties, lietotne jautā, ko tā drīkst glabāt serverī. Līdz atbildei serverī netiek saglabāts nekas. Izvēli var mainīt jebkurā brīdī sadaļā
          Profils → Datubāze un sinhronizācija.
        </p>
        <List>
          <li>
            <b>Iestatījumu sinhronizācija.</b> Tēma, sākumlapas izkārtojums, piezīmes un darāmie darbi, mērķi, izvēlne, priekšmetu krāsas un ikonas, tevis izvēlētais
            vārds un emocijzīme, kā arī izvēle rādīt tikai pieslēgšanās lapu. Tie seko tavam kontam citās ierīcēs.
          </li>
          <li>
            <b>Kalendāra sinhronizācija.</b> Stundu vai pārbaudes darbu saraksts (priekšmets, tēma, kabinets, laiks) slepenā adresē, ko lasa tavs kalendārs. Ikviens,
            kam ir šī adrese, var redzēt sarakstu, tāpēc nedalies ar to. Izslēdzot sinhronizāciju, saraksts tiek izdzēsts un adrese pārstāj darboties.
          </li>
          <li>
            <b>Anonīmi klases vidējie.</b> Ja tev ir Ģimenes komplekts, serveris saglabā klases vidējo atzīmi un klasesbiedru vidējo atzīmju sarakstu bez vārdiem, lai
            salīdzinājumu ar klasi redzētu arī klasesbiedri bez komplekta. Netiek saglabāts, no kura konta dati nāk un kura vērtība ir tava. Tāpēc šos datus nevar
            izdzēst kā tavus. Izslēdzot šo iespēju, jauni dati vairs netiek sūtīti, un vecos aizstāj jaunāki.
          </li>
        </List>
        <p>
          Iestatījumi un kalendāri ir piesaistīti iepriekš minētajam kodam, nevis vārdam vai e-pastam. Tāpēc pēc vēstules mēs tavus datus atrast nevaram, un tie tiek
          dzēsti pašā lietotnē: poga «Dzēst manus datus no servera» sadaļā Profils → Datubāze un sinhronizācija uzreiz izdzēš visus tavus iestatījumus un kalendārus.
        </p>
        <p>Ja tev ir mazāk nekā 13 gadu, datubāzes iespējas ieslēdz kopā ar vecākiem.</p>
      </Section>

      <Section title="Citi pakalpojumi">
        <List>
          <li><b>E-klase.</b> No tās nāk visi dati. Tavus pieprasījumus tai pārsūta serveris.</li>
          <li>
            <b>Mitinātājs.</b> Šī vietne un tās datubāze darbojas Cloudflare. Kā jebkurš mitinātājs, Cloudflare apstrādā pieprasījumu tehniskos datus (IP adresi,
            pārlūku), lai lapu piegādātu un aizsargātu.
          </li>
          <li>
            <b>Telegram.</b> Ja atver lietotni Telegramā, tiek ielādēts Telegram skripts, un Telegram zina, ka to atvēri. Bots uz ziņām atbild ar pogu un ziņas
            nesaglabā.
          </li>
          <li><b>Kalendāri.</b> Ja abonē kalendāru Google, Outlook vai Apple kalendārā, šie pakalpojumi paši lasa saraksta adresi.</li>
        </List>
        <p>
          Analītikas, reklāmu un izsekošanas nav. Sīkdatnes ir tikai tās, bez kurām nedarbotos pieslēgšanās, tāpēc atsevišķa piekrišana tām nav vajadzīga.
        </p>
      </Section>

      <Section title="Juridiskais pamats">
        <List>
          <li>Pieslēgšanās, datu rādīšana un ierīces kešatmiņa: lai sniegtu pakalpojumu, ko pats izvēlies (VDAR 6. panta 1. punkta b) apakšpunkts).</li>
          <li>Servera datubāze: tava piekrišana (VDAR 6. panta 1. punkta a) apakšpunkts). To var atsaukt jebkurā brīdī, un tas neietekmē iepriekš notikušo.</li>
          <li>Mitinātāja tehniskie dati: leģitīmās intereses, proti, vietnes drošība un darbība (VDAR 6. panta 1. punkta f) apakšpunkts).</li>
        </List>
      </Section>

      <Section title="Cik ilgi">
        <List>
          <li>Sesijas sīkdatnes glabājas līdz izrakstīšanās brīdim, bet ne ilgāk par 30 dienām. Konta koda sīkdatne glabājas līdz 400 dienām.</li>
          <li>Iestatījumi serverī glabājas, līdz tos izdzēs.</li>
          <li>Kalendāri glabājas, līdz sinhronizāciju izslēdz vai datus izdzēs.</li>
          <li>Anonīmos klases vidējos aizstāj jaunāki dati.</li>
        </List>
      </Section>

      <Section title="Tavas tiesības">
        <p>
          Tev ir tiesības piekļūt saviem datiem, tos labot un dzēst, atsaukt piekrišanu un iebilst pret apstrādi. Lielāko daļu vari izdarīt pats lietotnē: iestatījumus
          redzi un maini Profilā, datus serverī dzēs ar iepriekš minēto pogu, bet ierīcē tos izdzēš, notīrot pārlūka datus. Sūdzību var iesniegt Datu valsts
          inspekcijā ({ext("https://www.dvi.gov.lv", "dvi.gov.lv")}).
        </p>
      </Section>

      <Section title="Izmaiņas">
        <p>Ja politika mainīsies, jaunā versija būs šajā lapā ar jaunu datumu.</p>
      </Section>
    </>
  );
}

function Terms() {
  return (
    <>
      <p className="text-lg">
        {APP_NAME} ir bezmaksas, neoficiāls E-klases klients ar atvērtu pirmkodu ({ext(`${REPO}/blob/master/LICENSE`, "MIT licence")}). Lietojot to, tu piekrīti šiem
        noteikumiem un <a href={PRIVACY} className="font-medium text-primary underline-offset-4 hover:underline">privātuma politikai</a>.
      </p>

      <Section title="Lietotne nav E-klase">
        <p>
          {APP_NAME} nav saistīta ar E-klasi un tās uzturētājiem, un viņi par to neatbild. Ar E-klasi lietotne sazinās tāpat kā e-klase.lv, ar tavu kontu.
        </p>
      </Section>

      <Section title="Tavs konts">
        <p>
          Pieslēdzies tikai ar savu E-klases kontu vai kontu, ko tev atļauts lietot (piemēram, vecāka kontu). Ievēro arī E-klases lietošanas noteikumus. Par to, ko dari
          ar savu kontu, atbildi tu.
        </p>
      </Section>

      <Section title="Darbības E-klasē">
        <p>
          Lielākoties lietotne tikai lasa datus. Vēstules, ko nosūti, un vecāku kavējumu pieteikumi nonāk E-klasē tāpat kā no e-klase.lv, un tos saņem skola. Pirms
          nosūtīšanas tos pārbaudi.
        </p>
      </Section>

      <Section title="Dati var atšķirties">
        <p>
          Lietotne rāda to, ko atbild E-klase. Vidējās, atzīmju kalkulators, salīdzinājums ar klasi un statistika ir aprēķini, kas var atšķirties no E-klases vai būt
          novecojuši. Oficiālā informācija ir E-klasē.
        </p>
      </Section>

      <Section title="Ko nedrīkst">
        <List>
          <li>Ar lietotnes palīdzību piekļūt cita cilvēka kontam bez atļaujas.</li>
          <li>Traucēt servera darbību vai apiet tā ierobežojumus.</li>
          <li>Masveidā un automātiski lejupielādēt datus.</li>
        </List>
        <p>Ja šie noteikumi tiek pārkāpti, piekļuvi lietotnei var liegt.</p>
      </Section>

      <Section title="Bez garantijas">
        <p>
          Lietotne tiek piedāvāta tāda, kāda tā ir. Tā var pārstāt darboties, piemēram, kad E-klase maina savu sistēmu, un to var mainīt vai pārtraukt bez brīdinājuma.
          Ciktāl to atļauj likums, uzturētāji neatbild par zaudējumiem, kas radušies lietotnes dēļ, piemēram, par nepareizi parādītu atzīmi vai nokavētu mājasdarbu.
        </p>
      </Section>

      <Section title="Izmaiņas un likums">
        <p>
          Ja noteikumi mainīsies, jaunā versija būs šajā lapā ar jaunu datumu. Turpinot lietot lietotni, tu piekrīti jaunajai versijai. Noteikumiem piemēro Latvijas
          Republikas tiesību aktus.
        </p>
        <Contact />
      </Section>
    </>
  );
}

const DOCS = {
  [PRIVACY]: { title: "Privātuma politika", body: Privacy },
  [TERMS]: { title: "Lietošanas noteikumi", body: Terms },
};

/** Back where the reader came from, if that was this app; otherwise the app's start. */
function back(e: MouseEvent) {
  let ours = false;
  try {
    ours = !!document.referrer && new URL(document.referrer).origin === location.origin && !isLegalPath(new URL(document.referrer).pathname);
  } catch {
    /* no usable referrer */
  }
  if (ours && history.length > 1) {
    e.preventDefault();
    history.back();
  }
}

export default function Legal({ path }: { path: string }) {
  const doc = DOCS[path as keyof typeof DOCS] ?? DOCS[PRIVACY];
  const Body = doc.body;
  const other = path === TERMS ? PRIVACY : TERMS;
  useEffect(() => {
    const was = document.title;
    document.title = `${doc.title} · ${APP_NAME}`;
    return () => void (document.title = was);
  }, [doc.title]);

  return (
    <div className="min-h-dvh bg-background pt-[env(safe-area-inset-top)]">
      <div className="mx-auto w-full max-w-[44rem] px-5 pb-[calc(4rem+env(safe-area-inset-bottom))] min-[900px]:px-8">
        <header className="flex h-16 items-center gap-3 min-[900px]:h-20">
          <a href="/" onClick={back} className="-ml-2 flex h-11 items-center gap-2 rounded-md px-2 font-semibold hover:bg-accent">
            <ArrowLeft aria-hidden size={20} />
            <BrandMark className="size-7 rounded-lg text-base" />
            {APP_NAME}
          </a>
        </header>
        <main className="grid gap-8 pt-4 text-pretty">
          <div>
            <h1>{doc.title}</h1>
            <p className="mt-2 text-muted-foreground">Spēkā no {EFFECTIVE}.</p>
          </div>
          <Body />
        </main>
        <footer className="mt-14 border-t pt-6 text-muted-foreground">
          <a href={other} className="font-medium underline-offset-4 hover:underline">
            {DOCS[other].title} →
          </a>
        </footer>
      </div>
    </div>
  );
}
