import { useEffect, useRef, useState, type CSSProperties } from "react";
import { bus } from "../game/bus";
import type { DialogueLine } from "../i18n/dialogue";
import { storyLines } from "../i18n/story";
import { uiBgm } from "../audio/uiBgm";
import { nyxDisplayName, playerDisplayName, store, withNyxName } from "../state/store";
import { Breath } from "./StoryOverlays";
import { HappyApartment } from "./HappyApartment";
import { hasSubmittedSurvey, SurveyAgent, type SurveyEnding } from "./SurveyAgent";

const BROSSNET_PHOTO = "./game/props/brossnet_photo.png";

const SHEETS = {
  player: "./assets/sprites_clean/player_sheet.png",
  girl: "./assets/sprites_clean/chica_rescatista_sheet.png",
  hugo: "./assets/sprites_clean/hugo_sheet.png",
  amelia: "./assets/sprites_clean/amelia_sheet.png",
  koda: "./assets/sprites_clean/koda_sheet.png",
  nube: "./assets/sprites_clean/nube_sheet.png",
  chispita: "./assets/sprites_clean/chispita_sheet.png",
  noctis: "./assets/sprites_clean/noctis_sheet.png",
  byte: "./assets/sprites_clean/byte_sheet.png",
  axolux: "./assets/sprites_clean/axolux_sheet.png",
  tutuke: "./assets/sprites_clean/tutuke_sheet.png",
  sajani: "./assets/sprites_clean/sajani_sheet.png",
  isis: "./assets/sprites_clean/isis_sheet.png",
  mew: "./assets/sprites_clean/mew_sheet.png",
  mami: "./assets/sprites_clean/mami_sheet.png",
  saulo: "./assets/sprites_clean/saulo_sheet.png",
  dax: "./assets/sprites_clean/dax_sheet.png",
  dash: "./assets/sprites_clean/dash_sheet.png",
  pao: "./assets/sprites_clean/pao_sheet.png",
  orsy: "./assets/sprites_clean/orsy_sheet.png",
  neih: "./assets/sprites_clean/neih_sheet.png",
} as const;

type SheetKey = keyof typeof SHEETS;

type AwakenPhase = "black" | "breathing" | "archetypes" | "beams" | "white";
type HappyPhase = "apartment" | "kiss" | "titlecard" | "photo" | "credits";

function fillTokens(lines: DialogueLine[], lang: "es" | "en"): DialogueLine[] {
  const player = playerDisplayName(lang);
  const girl = store.data.rescuerName || (lang === "es" ? "ella" : "her");
  const nyx = nyxDisplayName();
  return lines.map((item) => ({
    ...item,
    text: withNyxName(
      item.text.replaceAll("{player}", player).replaceAll("{girl}", girl),
      nyx,
    ),
  }));
}

function waitDialogue(lines: DialogueLine[]): Promise<void> {
  store.setUiLock(true);
  return new Promise((resolve) => {
    const off = bus.on("dialogue:done", () => {
      off();
      store.setUiLock(false);
      resolve();
    });
    bus.emit("dialogue", { lines });
  });
}

function SpriteStrip({
  sheet,
  frame = 0,
  size = 64,
  className = "",
  label,
}: {
  sheet: SheetKey;
  frame?: number;
  size?: number;
  className?: string;
  label?: string;
}) {
  const style: CSSProperties = {
    width: size,
    height: size,
    backgroundImage: `url("${SHEETS[sheet]}")`,
    backgroundPosition: `${-frame * size}px 0px`,
    backgroundSize: `auto ${size}px`,
  };
  return (
    <div className={`redemption-sprite-wrap ${className}`}>
      <div className="redemption-sprite" style={style} aria-hidden />
      {label && <span className="redemption-sprite-label">{label}</span>}
    </div>
  );
}

interface CreditBlock {
  heading: string;
  body: string;
  citation?: string;
  sprites: Array<{ sheet: SheetKey; label?: string }>;
}

function buildCredits(lang: "es" | "en", player: string, girl: string): CreditBlock[] {
  if (lang === "es") {
    return [
      {
        heading: "Experiencias digitales y psique humana",
        body: "Una pantalla puede aislarnos cuando sustituye el vínculo humano, pero también puede convertirse en tecnología contemplativa y consciente: un espejo luminoso que, diseñado con empatía y propósito, acompaña la introspección y nos reconecta con la vida real.",
        citation: "Arias, H. (2025). Psicología Trascendental: Una propuesta integradora para la evolución de la conciencia humana.",
        sprites: [
          { sheet: "player", label: player },
          { sheet: "girl", label: girl },
        ],
      },
      {
        heading: "Psicología Trascendental — 7 Constructos",
        body: "El trabajo de Hugo Arias (2025) sintetiza la psicología analítica (Jung), la logoterapia (Frankl), la psicología humanista y transpersonal (Maslow, Rogers, Grof, Wilber) y la psicología cuántica (Goswami) en siete constructos operativos: Conciencia trascendental, Propósito trascendental, Sentido de vida, Energía psíquica y vibración, Arquetipo, Integración y Trascendencia.",
        citation: "Arias, H. (2025). Psicología Trascendental (Cap. IV, shigeru.dev / psicologiatranscendental.org).",
        sprites: [
          { sheet: "hugo", label: "Hugo" },
          { sheet: "amelia", label: "Amelia" },
        ],
      },
      {
        heading: "Modelo de Integración Trascendental (MIT)",
        body: "Tu recorrido por el Mundo Onírico refleja las cinco fases cíclicas del Modelo de Integración Trascendental (MIT): 1. Reconocimiento, 2. Confrontación con la Sombra (Noctis), 3. Integración de polaridades (Byte y Axolux), 4. Trascendencia y 5. Manifestación del propósito en la vida cotidiana.",
        citation: "Arias, H. (2025). Modelo terapéutico de la Psicología Trascendental (Cap. V BIS).",
        sprites: [
          { sheet: "noctis", label: "Noctis" },
          { sheet: "byte", label: "Byte" },
          { sheet: "axolux", label: "Axolux" },
        ],
      },
      {
        heading: "El Espejo Espiritual: videojuegos como tests psicológicos",
        body: "En la arquitectura Espejo Espiritual, Psicología Trascendental adapta el paradigma PsychoGAT para convertir escalas psicométricas en experiencias narrativas interactivas guiadas por agentes especializados (diseño de juego, control narrativo y crítica de calidad) bajo supervisión ética Human-in-the-Loop.",
        citation: "Arias, H. (2025), Espejo Espiritual · Referencia de apoyo: Yang et al. (2024), PsychoGAT (arXiv:2402.12326).",
        sprites: [
          { sheet: "koda", label: "Koda" },
          { sheet: "nube", label: "Nube" },
          { sheet: "chispita", label: "Chispita" },
        ],
      },
      {
        heading: "Por qué el engagement transforma la evaluación",
        body: "A diferencia de los tests típicos de papel y lápiz —que suelen sentirse repetitivos o agotadores y reducen la atención—, la evaluación basada en videojuegos eleva el involucramiento y la motivación. Revisiones sistemáticas muestran que incorporar diseño de juego sin perder rigor científico puede mejorar la experiencia y la calidad de los datos.",
        citation: "Referencia de apoyo: Lumsden et al. (2016), JMIR Serious Games, 4(2):e11 (revisión de 33 estudios).",
        sprites: [
          { sheet: "tutuke", label: "Tutuke" },
          { sheet: "sajani", label: "Sajani" },
          { sheet: "isis", label: "Isis" },
          { sheet: "mew", label: "Mew" },
        ],
      },
      {
        heading: "Evidencia más allá del papel y lápiz",
        body: "Metaanálisis recientes sobre evaluaciones basadas en juegos (Game-Related Assessments) respaldan relaciones positivas y significativas con medidas cognitivas tradicionales, especialmente cuando se integran múltiples indicadores conductuales durante la experiencia jugable.",
        citation: "Referencia de apoyo: Bipp, Wee, Walczok & Hansal (2024), Journal of Intelligence, 12(12), 129 (52 muestras, >6,100 participantes).",
        sprites: [
          { sheet: "mami", label: "Mami" },
          { sheet: "saulo", label: "Saulo" },
          { sheet: "dax", label: "Dax" },
        ],
      },
      {
        heading: "Manifestación: volver a quienes amas",
        body: "En palabras de la Psicología Trascendental, la tecnología tiene sentido cuando actúa como mediadora del despertar y te devuelve a tu familia, tus amigos y a lo que construyes con tus propias manos. Gracias por volver a casa.",
        sprites: [
          { sheet: "dash", label: "Dash" },
          { sheet: "pao", label: "Pao" },
          { sheet: "orsy", label: "Orsy" },
          { sheet: "neih", label: "Neih" },
        ],
      },
    ];
  }
  return [
    {
      heading: "Digital Experiences and the Human Psyche",
      body: "A screen can isolate us when it replaces human bonds, yet it can also act as contemplative, conscious technology: a luminous mirror that—when crafted with empathy and purpose—supports introspection and reconnects us with real life.",
      citation: "Arias, H. (2025). Psicología Trascendental: An Integrative Proposal for the Evolution of Human Consciousness.",
      sprites: [
        { sheet: "player", label: player },
        { sheet: "girl", label: girl },
      ],
    },
    {
      heading: "Psicología Trascendental — 7 Operational Constructs",
      body: "Hugo Arias's (2025) framework synthesizes analytical psychology (Jung), logotherapy (Frankl), humanistic and transpersonal psychology (Maslow, Rogers, Grof, Wilber), and quantum psychology (Goswami) into seven operational constructs: Transcendental Consciousness, Transcendental Purpose, Meaning in Life, Psychic Energy & Vibration, Archetype, Integration, and Transcendence.",
      citation: "Arias, H. (2025). Psicología Trascendental (Ch. IV, shigeru.dev / psicologiatranscendental.org).",
      sprites: [
        { sheet: "hugo", label: "Hugo" },
        { sheet: "amelia", label: "Amelia" },
      ],
    },
    {
      heading: "Transcendental Integration Model (MIT)",
      body: "Your journey through the Dreamworld mirrors the five cyclical phases of the Transcendental Integration Model (MIT): 1. Recognition, 2. Confrontation with the Shadow (Noctis), 3. Integration of inner polarities (Byte & Axolux), 4. Transcendence, and 5. Manifestation of purpose in daily life.",
      citation: "Arias, H. (2025). Therapeutic Model of Transcendental Psychology (Ch. V BIS).",
      sprites: [
        { sheet: "noctis", label: "Noctis" },
        { sheet: "byte", label: "Byte" },
        { sheet: "axolux", label: "Axolux" },
      ],
    },
    {
      heading: "Espejo Espiritual: Video Games as Psychological Tests",
      body: "Through the Espejo Espiritual architecture, Psicología Trascendental adapts the PsychoGAT paradigm to turn psychometric scales into interactive narrative experiences guided by specialized agents (game design, narrative control, and quality critique) under Human-in-the-Loop ethical oversight.",
      citation: "Arias, H. (2025), Espejo Espiritual · Supporting reference: Yang et al. (2024), PsychoGAT (arXiv:2402.12326).",
      sprites: [
        { sheet: "koda", label: "Koda" },
        { sheet: "nube", label: "Nube" },
        { sheet: "chispita", label: "Chispita" },
      ],
    },
    {
      heading: "Why Engagement Transforms Assessment",
      body: "Unlike typical paper-and-pencil tests—which often feel repetitive or fatiguing and lower attention—game-based assessment boosts motivation and engagement. Systematic reviews show that thoughtful game mechanics, when scientific rigor is preserved, can strengthen participant engagement and data quality.",
      citation: "Supporting reference: Lumsden et al. (2016), JMIR Serious Games, 4(2):e11 (systematic review of 33 studies).",
      sprites: [
        { sheet: "tutuke", label: "Tutuke" },
        { sheet: "sajani", label: "Sajani" },
        { sheet: "isis", label: "Isis" },
        { sheet: "mew", label: "Mew" },
      ],
    },
    {
      heading: "Evidence Beyond Paper and Pencil",
      body: "Recent meta-analytic evidence on Game-Related Assessments confirms meaningful positive relationships with traditional cognitive measures—particularly when multiple behavioral indicators from gameplay are combined.",
      citation: "Supporting reference: Bipp, Wee, Walczok & Hansal (2024), Journal of Intelligence, 12(12), 129 (52 samples, >6,100 participants).",
      sprites: [
        { sheet: "mami", label: "Mami" },
        { sheet: "saulo", label: "Saulo" },
        { sheet: "dax", label: "Dax" },
      ],
    },
    {
      heading: "Manifestation: Returning to Those You Love",
      body: "In the spirit of Psicología Trascendental, technology fulfills its highest role when it mediates awakening and brings you back to your family, your friends, and what you build with your own hands. Thank you for coming home.",
      sprites: [
        { sheet: "dash", label: "Dash" },
        { sheet: "pao", label: "Pao" },
        { sheet: "orsy", label: "Orsy" },
        { sheet: "neih", label: "Neih" },
      ],
    },
  ];
}

export function RedemptionEnding({
  mode,
  loopIntro = false,
  onEnterWhiteDoor,
  onTitle,
}: {
  mode: "awaken" | "happy";
  /** Déjà-vu loop path: Hugo first explains why it was lived twice. */
  loopIntro?: boolean;
  onEnterWhiteDoor: () => void;
  onTitle: () => void;
}) {
  const lang = store.data.lang;
  const [awakenPhase, setAwakenPhase] = useState<AwakenPhase>("black");
  const [happyPhase, setHappyPhase] = useState<HappyPhase>("apartment");
  const [photoFaded, setPhotoFaded] = useState(false);
  const [tick, setTick] = useState(0);
  const [creditsDone, setCreditsDone] = useState(false);
  const [surveyDismissed, setSurveyDismissed] = useState(false);
  const [forceSurvey, setForceSurvey] = useState(false);
  const detectedEnding: SurveyEnding =
    store.hasFlag("nyxRedeemed") && store.data.finaleSeen
      ? "both"
      : store.hasFlag("nyxRedeemed")
        ? "nyx_redemption"
        : "happy";
  const showSurvey =
    happyPhase === "credits" &&
    (creditsDone || forceSurvey) &&
    !surveyDismissed &&
    !hasSubmittedSurvey();
  const breathDone = useRef<(() => void) | null>(null);
  const onEnterRef = useRef(onEnterWhiteDoor);
  onEnterRef.current = onEnterWhiteDoor;

  useEffect(() => {
    const id = window.setInterval(() => setTick((v) => (v + 1) % 4), 260);
    return () => window.clearInterval(id);
  }, []);

  // Mode A: Black screen -> Hugo's voice -> Archetypes -> Ray of light -> White -> Hugo decide -> White door
  useEffect(() => {
    if (mode !== "awaken") return;
    let alive = true;
    const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
    store.setFlag("nyxRedemption");
    uiBgm.set("nyxAngelic");

    void (async () => {
      setAwakenPhase("black");
      await sleep(700);
      if (!alive) return;
      if (loopIntro) {
        await waitDialogue(
          fillTokens(
            [
              {
                speaker: "hugo",
                portrait: "hugo_calm",
                text:
                  lang === "es"
                    ? "Eso que sentiste tiene nombre: déjà vu. Es la sensación de que ya viviste algo que en realidad está pasando por primera vez."
                    : "What you felt has a name: déjà vu. It's the feeling that you've already lived something that is actually happening for the first time.",
              },
              {
                speaker: "hugo",
                portrait: "hugo_calm",
                text:
                  lang === "es"
                    ? "Pasa cuando la parte de tu mente que dice 'esto me resulta familiar' se activa sin un recuerdo real detrás. Tu memoria se dispara un instante antes que tu conciencia, y el presente se siente como si fuera pasado."
                    : "It happens when the part of your mind that says 'this feels familiar' fires without a real memory behind it. Your memory lights up a moment before your awareness does, and the present feels like the past.",
              },
              {
                speaker: "hugo",
                portrait: "hugo_calm",
                text:
                  lang === "es"
                    ? "Por un momento es normal. Pero cuando se repite y no se va, ya no es un déjà vu: es una señal de que estás atrapado en un ciclo, haciendo lo mismo una y otra vez aunque ya sepas cómo termina."
                    : "For a moment, it's normal. But when it repeats and won't go away, it's no longer déjà vu: it's a sign you're trapped in a cycle, doing the same thing over and over even though you already know how it ends.",
              },
              {
                speaker: "hugo",
                portrait: "hugo_calm",
                text:
                  lang === "es"
                    ? "Lo viviste dos veces porque así funciona la trampa: el ciclo se repite hasta que decides romperlo. Y hoy lo rompiste."
                    : "You lived it twice because that's how the trap works: the cycle repeats until you decide to break it. And today, you broke it.",
              },
            ],
            lang,
          ),
        );
        if (!alive) return;
      }
      await waitDialogue(fillTokens(storyLines.redemptionHugo[lang].slice(0, 1), lang));
      if (!alive) return;

      store.setUiLock(true);
      await new Promise<void>((resolve) => {
        breathDone.current = resolve;
        setAwakenPhase("breathing");
      });
      if (!alive) return;
      breathDone.current = null;
      store.setUiLock(false);
      setAwakenPhase("black");

      await waitDialogue(fillTokens(storyLines.redemptionHugo[lang].slice(1), lang));
      if (!alive) return;

      setAwakenPhase("archetypes");
      await sleep(450);
      if (!alive) return;
      await waitDialogue(fillTokens(storyLines.redemptionNoctis[lang], lang));
      if (!alive) return;
      await waitDialogue(fillTokens(storyLines.redemptionByte[lang], lang));
      if (!alive) return;
      await waitDialogue(fillTokens(storyLines.redemptionAxolux[lang], lang));
      if (!alive) return;

      // Archetypes fire converging rays of light at player's avatar and black turns white.
      setAwakenPhase("beams");
      await sleep(2300);
      if (!alive) return;

      setAwakenPhase("white");
      await sleep(500);
      if (!alive) return;
      await waitDialogue(fillTokens(storyLines.redemptionDecide[lang], lang));
      if (!alive) return;

      store.clearFlag("nyxRedemption");
      onEnterRef.current();
    })();

    return () => {
      alive = false;
      store.clearFlag("nyxRedemption");
      store.setUiLock(false);
    };
  }, [mode, lang, loopIntro]);

  // Mode B: Tidy apartment -> Girl line -> Happy Ending title card -> Brossnet photo -> Scrolling credits
  useEffect(() => {
    if (mode !== "happy") return;
    let alive = true;
    let cancelSwell: (() => void) | null = null;
    const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
    store.setFlag("nyxHappyEnding");
    uiBgm.set("nyxAngelic");

    void (async () => {
      setHappyPhase("apartment");
      await sleep(650);
      if (!alive) return;
      await waitDialogue(fillTokens(storyLines.happyEndingGirl[lang], lang));
      if (!alive) return;
      await sleep(350);
      if (!alive) return;
      setHappyPhase("kiss");
      await sleep(700);
      if (!alive) return;
      cancelSwell = uiBgm.swell();
      await sleep(3200);
      if (!alive) return;
      setHappyPhase("titlecard");
    })();

    return () => {
      alive = false;
      cancelSwell?.();
      store.clearFlag("nyxHappyEnding");
      store.setUiLock(false);
    };
  }, [mode, lang]);

  const walkFrame = tick === 1 ? 1 : tick === 3 ? 2 : 0;
  const player = playerDisplayName(lang);
  const girl = store.data.rescuerName || (lang === "es" ? "ella" : "her");
  const startsWithI = /^h?i/i.test(girl.trim());
  const photoCaption =
    lang === "es"
      ? `${player} ${startsWithI ? "e" : "y"} ${girl} — De vuelta a la realidad`
      : `${player} & ${girl} — Back to reality`;

  if (mode === "awaken") {
    const isWhite = awakenPhase === "white";
    const showArchetypes = awakenPhase === "archetypes" || awakenPhase === "beams";
    const showBeams = awakenPhase === "beams";
    return (
      <div
        className={`redemption-screen awaken phase-${awakenPhase}`}
        data-testid="redemption-awaken"
        data-phase={awakenPhase}
      >
        <div className="redemption-motes" aria-hidden>
          <span /><span /><span /><span /><span /><span />
        </div>

        {showArchetypes && (
          <div className="redemption-ceremony" data-testid="redemption-ceremony">
            {showBeams && (
              <svg className="redemption-beams-svg" viewBox="0 0 600 420" preserveAspectRatio="none" aria-hidden>
                <defs>
                  <filter id="beamGlow" filterUnits="userSpaceOnUse" x="-60" y="-60" width="720" height="540">
                    <feGaussianBlur stdDeviation="6" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                {/* Axolux (left) -> Player (center) */}
                <line className="r-beam r-beam-axolux" x1="120" y1="175" x2="300" y2="210" filter="url(#beamGlow)" />
                {/* Noctis (right) -> Player (center) */}
                <line className="r-beam r-beam-noctis" x1="480" y1="175" x2="300" y2="210" filter="url(#beamGlow)" />
                {/* Byte (bottom) -> Player (center) */}
                <line className="r-beam r-beam-byte" x1="300" y1="355" x2="300" y2="210" filter="url(#beamGlow)" />
                {/* Convergent white core */}
                <circle className="r-beam-core" cx="300" cy="210" r="24" filter="url(#beamGlow)" />
              </svg>
            )}

            <div className="redemption-post post-axolux">
              <div className="redemption-halo halo-cyan" />
              <SpriteStrip sheet="axolux" frame={walkFrame} size={64} label="Axolux" />
            </div>
            <div className="redemption-post post-noctis">
              <div className="redemption-halo halo-gold" />
              <SpriteStrip sheet="noctis" frame={walkFrame} size={64} label="Noctis" />
            </div>
            <div className="redemption-post post-byte">
              <div className="redemption-halo halo-magenta" />
              <SpriteStrip sheet="byte" frame={walkFrame} size={64} label="Byte" />
            </div>
            <div className="redemption-post post-player">
              <div className={`redemption-halo halo-white${showBeams ? " burst" : ""}`} />
              <SpriteStrip sheet="player" frame={0} size={72} label={player} />
            </div>
          </div>
        )}

        {awakenPhase === "breathing" && (
          <Breath
            lang={lang}
            guided
            guidance={storyLines.redemptionBreathing[lang].map((item) => item.text)}
            onDone={() => breathDone.current?.()}
          />
        )}

        <div className={`redemption-white-wash${showBeams ? " rising" : ""}${isWhite ? " full" : ""}`} aria-hidden />
      </div>
    );
  }

  // Mode B: Happy Ending -> Brossnet Photo -> Credits
  const blocks = buildCredits(lang, player, girl);

  return (
    <div
      className={`redemption-screen happy phase-${happyPhase}`}
      data-testid="redemption-happy"
      data-phase={happyPhase}
    >
      {(happyPhase === "apartment" || happyPhase === "kiss" || happyPhase === "titlecard") && (
        <div className="happy-apartment" data-testid="happy-apartment">
          <HappyApartment player={player} girl={girl} kissing={happyPhase === "kiss"} />

          {happyPhase === "titlecard" && (
            <div className="happy-title-card" data-testid="happy-title-card">
              <div className="happy-title-kicker">SHIGERU WORLD</div>
              <h2>
                {lang === "es" ? "FINAL FELIZ: De vuelta a casa" : "HAPPY ENDING: Back Home"}
              </h2>
              <p>
                {lang === "es"
                  ? "La pantalla se apagó. La vida real te estaba esperando."
                  : "The screen went dark. Real life was waiting for you."}
              </p>
              <button
                type="button"
                className="btn primary"
                data-testid="happy-continue-photo"
                onClick={() => setHappyPhase("photo")}
              >
                {lang === "es" ? "Continuar" : "Continue"}
              </button>
            </div>
          )}
        </div>
      )}

      {happyPhase === "photo" && (
        <div className="happy-photo-stage" data-testid="happy-brossnet-photo">
          <div className="polaroid-frame photo-cast">
            <img
              className={`photo-asset happy-ending-photo${photoFaded ? " faded" : ""}`}
              src={BROSSNET_PHOTO}
              alt=""
              draggable={false}
              onLoad={() => window.requestAnimationFrame(() => window.requestAnimationFrame(() => setPhotoFaded(true)))}
            />
            <p data-testid="happy-photo-caption">{photoCaption}</p>
          </div>
          <button
            type="button"
            className="btn primary"
            data-testid="happy-watch-credits"
            onClick={() => {
              setCreditsDone(false);
              setHappyPhase("credits");
            }}
          >
            {lang === "es" ? "Ver créditos" : "Watch credits"}
          </button>
        </div>
      )}

      {happyPhase === "credits" && (
        <div className="happy-credits" data-testid="happy-credits">
          <button
            type="button"
            className="btn happy-credits-skip"
            data-testid="happy-credits-skip"
            onClick={() => {
              if (!surveyDismissed && !hasSubmittedSurvey()) {
                setCreditsDone(true);
                setForceSurvey(true);
              } else {
                onTitle();
              }
            }}
          >
            {lang === "es" ? "Saltar créditos" : "Skip credits"}
          </button>

          <div
            className={`happy-credits-track${creditsDone ? " done" : ""}`}
            onAnimationEnd={() => setCreditsDone(true)}
          >
            <header className="credits-hero">
              <div className="credits-kicker">SHIGERU WORLD</div>
              <h1>
                {lang === "es" ? "FINAL FELIZ: De vuelta a casa" : "HAPPY ENDING: Back Home"}
              </h1>
              <p className="credits-sub">
                {lang === "es"
                  ? "Psicología, narrativa interactiva y el poder de volver a lo real"
                  : "Psychology, interactive storytelling, and the power of returning to what is real"}
              </p>
            </header>

            {blocks.map((block, idx) => (
              <section className="credits-block" key={idx}>
                <div className="credits-sprites">
                  {block.sprites.map((sp) => (
                    <SpriteStrip
                      key={sp.sheet}
                      sheet={sp.sheet}
                      // Amelia's sheet is ordered by direction (0 front, 1 back, 2 left, 3 right, then repeats),
                      // so cycle only her two front-facing frames (0 and 4).
                      frame={sp.sheet === "amelia" ? (tick % 2 === 0 ? 0 : 4) : walkFrame}
                      size={56}
                      label={sp.label}
                    />
                  ))}
                </div>
                <h3>{block.heading}</h3>
                <p>{block.body}</p>
                {block.citation && <p className="credits-citation">{block.citation}</p>}
              </section>
            ))}

            <footer className="credits-footer">
              <div className="credits-author">
                {lang === "es"
                  ? "Creado por Hugo Arias (shigeru.dev)"
                  : "Created by Hugo Arias (shigeru.dev)"}
              </div>
              <p className="credits-thanks">
                {lang === "es"
                  ? "Gracias por jugar SHIGERU WORLD."
                  : "Thank you for playing SHIGERU WORLD."}
              </p>
              <button
                type="button"
                className="btn primary"
                data-testid="happy-credits-title"
                onClick={onTitle}
              >
                {lang === "es" ? "Volver al título" : "Back to title"}
              </button>
            </footer>
          </div>
          {showSurvey && (
            <SurveyAgent
              lang={lang}
              detectedEnding={detectedEnding}
              onDismiss={() => setSurveyDismissed(true)}
              onReturnToTitle={onTitle}
            />
          )}
        </div>
      )}
    </div>
  );
}
