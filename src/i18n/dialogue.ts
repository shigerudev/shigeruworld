import type { Lang } from "../state/store";

export interface DialogueLine {
  speaker: string;
  portrait: string;
  text: string;
  /** Optional display name override (e.g. Doña Tala instead of Mami). */
  name?: string;
  /** Distorted/glitch presentation for succubus lines. */
  glitch?: boolean;
}

type Lines = Record<Lang, DialogueLine[]>;

export const dialogues: Record<string, Lines> = {
  hugoIntro: {
    es: [
      { speaker: "hugo", portrait: "hugo", text: "¡Hola! Soy Hugo, aunque en este mundo me dicen Shigeru. Bienvenido a casa." },
      { speaker: "hugo", portrait: "hugo_think", text: "Los fuegos artificiales asustaron a Tutuke, Mew, Isis y Sajani, y salieron corriendo. ¿Me ayudas a traerlos de vuelta?" },
      { speaker: "hugo", portrait: "hugo", text: "Toma el ShigeruGear. Mis agentes de IA te darán pistas vivas: qué objeto atrae a cada mascota y dónde mirar." },
      { speaker: "hugo", portrait: "hugo_calm", text: "Cuando quieras conocerme mejor, pregunta. Y si ves la alfombra del tercer ojo, ahí empieza mi Mundo Onírico." },
    ],
    en: [
      { speaker: "hugo", portrait: "hugo", text: "Hi! I'm Hugo, though in this world they call me Shigeru. Welcome home." },
      { speaker: "hugo", portrait: "hugo_think", text: "The fireworks frightened Tutuke, Mew, Isis, and Sajani, and they ran off. Will you help me bring them back?" },
      { speaker: "hugo", portrait: "hugo", text: "Take the ShigeruGear. My AI agents will give you live hints: which item attracts each pet, and where to look." },
      { speaker: "hugo", portrait: "hugo_calm", text: "Whenever you want to know me better, just ask. And if you see the third-eye rug, my Dreamworld begins there." },
    ],
  },
  hugoMenuLife: {
    es: [
      { speaker: "hugo", portrait: "hugo", text: "Soy Hugo Arias, de Guatemala. Psicólogo con más de 10 años de experiencia, formado en la USAC entre 2010 y 2020." },
      { speaker: "hugo", portrait: "hugo_think", text: "Después me reinventé: 2 años como Java & AI Developer, con el entrenamiento intensivo de Alura LATAM / Oracle. Hoy soy cofundador de Redtec: creamos agentes de IA para empresas en Latinoamérica." },
    ],
    en: [
      { speaker: "hugo", portrait: "hugo", text: "I'm Hugo Arias, from Guatemala. A psychologist with more than 10 years of experience, trained at USAC from 2010 to 2020." },
      { speaker: "hugo", portrait: "hugo_think", text: "Then I reinvented myself: 2 years as a Java & AI Developer, through Alura LATAM / Oracle intensive training. Today I'm a cofounder of Redtec: we build AI agents for businesses in Latin America." },
    ],
  },
  hugoMenuPhilosophy: {
    es: [
      { speaker: "hugo", portrait: "hugo_calm", text: "Construyo software con alma humana y rigor técnico. Me veo como arquitecto y orquestador de IA." },
      { speaker: "hugo", portrait: "hugo", text: "Me importan la UX guiada por psicología, el Spec-Driven Development y el Human-in-the-Loop: la persona decide, la máquina acompaña." },
    ],
    en: [
      { speaker: "hugo", portrait: "hugo_calm", text: "I build software with human soul and technical rigor. I work as an AI architect and orchestrator." },
      { speaker: "hugo", portrait: "hugo", text: "I care about psychology-driven UX, Spec-Driven Development, and Human-in-the-Loop: the person decides, the machine accompanies." },
    ],
  },
  hugoMenuEye: {
    es: [
      { speaker: "hugo", portrait: "hugo_calm", text: "El poder del tercer ojo es mi juego interior: mirar con empatía, sin prisa, hasta que la mente se vuelve un paisaje." },
      { speaker: "hugo", portrait: "hugo", text: "Pisa la alfombra cuando estés listo. Allá viven Axolux, Noctis y Byte." },
    ],
    en: [
      { speaker: "hugo", portrait: "hugo_calm", text: "The third-eye power is my inner game: looking with empathy, without hurry, until the mind becomes a landscape." },
      { speaker: "hugo", portrait: "hugo", text: "Step on the rug when you are ready. Axolux, Noctis, and Byte live there." },
    ],
  },
  hugoNeedPets: {
    es: [{ speaker: "hugo", portrait: "hugo_think", text: "Aún faltan patitas y algunos recuerdos. El ShigeruGear te dice qué sigue. Yo estaré aquí, con café." }],
    en: [{ speaker: "hugo", portrait: "hugo_think", text: "Some paws and memories are still missing. The ShigeruGear will tell you what's next. I'll be here, with coffee." }],
  },
  amelia: {
    es: [
      { speaker: "amelia", portrait: "amelia", text: "Hola, soy Amelia, esposa de Hugo y abogada de la ONU. Esta casa siempre tiene café, código y cuatro corazones peludos." },
      { speaker: "amelia", portrait: "amelia_warm", text: "Tutuke es el más travieso, Mew observa todo, Isis pide calma y Sajani se derrite con la comida de Mami." },
      { speaker: "amelia", portrait: "amelia_soft", text: "Hugo escucha como psicólogo y construye como ingeniero. Si lo ves frente a la PC, está orquestando otra idea con cuidado." },
    ],
    en: [
      { speaker: "amelia", portrait: "amelia", text: "Hi, I'm Amelia, Hugo's wife and a UN lawyer. This home always has coffee, code, and four furry hearts." },
      { speaker: "amelia", portrait: "amelia_warm", text: "Tutuke is the mischief, Mew watches everything, Isis asks for calm, and Sajani melts for Mami's cooking." },
      { speaker: "amelia", portrait: "amelia_soft", text: "Hugo listens like a psychologist and builds like an engineer. If you see him at the PC, he is orchestrating another careful idea." },
    ],
  },
  mami: {
    es: [
      { speaker: "mami", portrait: "mami", text: "¡Pase, pase! Soy Mirtala, pero todos me llaman doña Tala. Saulo y yo vivimos aquí, cerquita del parque." },
      { speaker: "mami", portrait: "mami_laugh", text: "Hugo de niño preguntaba el porqué de todo. Luego escuchaba, como si cada historia mereciera un lugar seguro." },
      { speaker: "mami", portrait: "mami_dish", text: "Llévese este plato casero. Sajani y Chispita cruzan la calle solo por olerlo. Y dígale a Hugo que coma bien." },
    ],
    en: [
      { speaker: "mami", portrait: "mami", text: "Come in, come in! I'm Mirtala, but everyone calls me doña Tala. Saulo and I live here, close to the park." },
      { speaker: "mami", portrait: "mami_laugh", text: "Little Hugo asked why about everything. Then he listened, as if every story deserved a safe place." },
      { speaker: "mami", portrait: "mami_dish", text: "Take this homemade plate. Sajani and Chispita cross the street just to smell it. And tell Hugo to eat well." },
    ],
  },
  mamiAgain: {
    es: [{ speaker: "mami", portrait: "mami_spoon", text: "La cocina sigue caliente. Si ve a Saulo en el parque, dígale que no se aleje mucho." }],
    en: [{ speaker: "mami", portrait: "mami_spoon", text: "The kitchen is still warm. If you see Saulo in the park, tell him not to wander far." }],
  },
  saulo: {
    es: [
      { speaker: "saulo", portrait: "saulo", text: "¡Hola! Soy Saulo, el hermano pequeño de Hugo. Tengo 8 años y este parque es mi reino." },
      { speaker: "saulo", portrait: "saulo_wow", text: "Hugo me enseña a armar cosas y a no rendirme. Ayer vi a Chispita correr detrás de una mariposa." },
      { speaker: "saulo", portrait: "saulo_laugh", text: "Si encuentras a Nube, háblale bajito. Los gatos del parque son tímidos, pero curiosos." },
    ],
    en: [
      { speaker: "saulo", portrait: "saulo", text: "Hi! I'm Saulo, Hugo's little brother. I'm 8, and this park is my kingdom." },
      { speaker: "saulo", portrait: "saulo_wow", text: "Hugo teaches me to build things and not give up. Yesterday I saw Chispita chase a butterfly." },
      { speaker: "saulo", portrait: "saulo_laugh", text: "If you find Nube, speak softly. Park cats are shy, but curious." },
    ],
  },
  dax: {
    es: [
      { speaker: "dax", portrait: "dax", text: "¿Qué onda? Soy Dax, hermano de Hugo y DJ. El barrio suena mejor cuando alguien vuelve a casa." },
      { speaker: "dax", portrait: "dax_dj", text: "Si juntas a todas las mascotas y los recuerdos clave, el barrio va a sonar distinto." },
    ],
    en: [
      { speaker: "dax", portrait: "dax", text: "Hey! I'm Dax, Hugo's brother and a DJ. The neighborhood sounds better when someone comes home." },
      { speaker: "dax", portrait: "dax_dj", text: "If you gather every pet and the key memories, the neighborhood is going to sound different." },
    ],
  },
  daxAgain: {
    es: [{ speaker: "dax", portrait: "dax_listen", text: "Koda suele posarse cerca de los árboles altos del parque." }],
    en: [{ speaker: "dax", portrait: "dax_listen", text: "Koda likes to perch near the tall park trees." }],
  },
  dash: {
    es: [
      { speaker: "dash", portrait: "dash", text: "¡Ey! Soy Dash, mejor amigo de Hugo y músico. Paola y yo venimos a jugar Pump It Up cuando el día pesa." },
      { speaker: "dash", portrait: "dash_sing", text: "Hugo escucha de verdad, incluso cuando hablamos de canciones a medias." },
    ],
    en: [
      { speaker: "dash", portrait: "dash", text: "Hey! I'm Dash, Hugo's best friend and a musician. Paola and I play Pump It Up when the day feels heavy." },
      { speaker: "dash", portrait: "dash_sing", text: "Hugo really listens, even when we talk in half-finished songs." },
    ],
  },
  pao: {
    es: [
      { speaker: "pao", portrait: "pao", text: "Soy Paola, esposa de Dash. Aquí me dicen Pao. El pad de baile es nuestro pequeño escenario." },
      { speaker: "pao", portrait: "pao_cheer", text: "Hugo celebra los logros ajenos como si fueran propios. Por eso la gente vuelve a su mesa." },
    ],
    en: [
      { speaker: "pao", portrait: "pao", text: "I'm Paola, Dash's wife. Here they call me Pao. The dance pad is our little stage." },
      { speaker: "pao", portrait: "pao_cheer", text: "Hugo celebrates other people's wins as if they were his own. That's why people come back to his table." },
    ],
  },
  orsy: {
    es: [
      { speaker: "orsy", portrait: "orsy", text: "Soy Orsy, mejor amigo de Hugo. Reparo computadoras y también ideas que se traban." },
      { speaker: "orsy", portrait: "orsy_fix", text: "Si algo se traba, vuelve. Me gusta dejar las cosas funcionando." },
    ],
    en: [
      { speaker: "orsy", portrait: "orsy", text: "I'm Orsy, Hugo's best friend. I repair computers, and ideas that get stuck too." },
      { speaker: "orsy", portrait: "orsy_fix", text: "If something gets stuck, come back. I like leaving things working." },
    ],
  },
  neih: {
    es: [
      { speaker: "neih", portrait: "neih", text: "Soy Neih, diseñadora gráfica y pareja de Orsy. Me gusta cuando la interfaz se siente humana." },
      { speaker: "neih", portrait: "neih_idea", text: "Hugo habla de UX con empatía clínica: primero entiende a la persona, después dibuja la pantalla." },
    ],
    en: [
      { speaker: "neih", portrait: "neih", text: "I'm Neih, a graphic designer and Orsy's partner. I love it when an interface feels human." },
      { speaker: "neih", portrait: "neih_idea", text: "Hugo talks about UX with clinical empathy: first understand the person, then draw the screen." },
    ],
  },
  trophy: {
    es: [
      { speaker: "system", portrait: "hugo_calm", text: "La estantería de trofeos guarda el brillo de un hackathon. Hugo la mira cuando una idea por fin compila." },
    ],
    en: [
      { speaker: "system", portrait: "hugo_calm", text: "The trophy shelf holds a hackathon glint. Hugo looks at it when an idea finally compiles." },
    ],
  },
  bookshelf: {
    es: [
      { speaker: "system", portrait: "hugo_think", text: "La estantería mezcla psicología, arquetipos y notas clínicas. Un marcapáginas dice: escuchar es una forma de rigor." },
    ],
    en: [
      { speaker: "system", portrait: "hugo_think", text: "The shelf mixes psychology, archetypes, and clinical notes. A bookmark says: listening is a form of rigor." },
    ],
  },
  journalPickup: {
    es: [{ speaker: "system", portrait: "hugo_calm", text: "Encuentras el diario psicológico de Hugo. Las páginas huelen a café y a preguntas bien hechas." }],
    en: [{ speaker: "system", portrait: "hugo_calm", text: "You find Hugo's psychology journal. The pages smell like coffee and well-asked questions." }],
  },
  console: {
    es: [
      { speaker: "system", portrait: "player", text: "La consola retro guarda una partida de SOS: Save Our Souls, el juego introspectivo de la Global Game Jam 2025. Al lado, un sticker de Dejavu Game Studio." },
    ],
    en: [
      { speaker: "system", portrait: "player", text: "The retro console holds a save of SOS: Save Our Souls, the introspective Global Game Jam 2025 game. Beside it, a Dejavu Game Studio sticker." },
    ],
  },
  futbol: {
    es: [
      { speaker: "mami", portrait: "mami", text: "¡Ah, esa pelota! Es de Yonathan. A mi Huguito nunca le gustó el fútbol… él prefería quedarse adentro con su Game Boy." },
    ],
    en: [
      { speaker: "mami", portrait: "mami", text: "Oh, that ball! It's Yonathan's. My little Hugo never liked soccer… he'd rather stay inside with his Game Boy." },
    ],
  },
  gameboy: {
    es: [
      { speaker: "narrator", portrait: "", text: "Encendés el Game Boy… 151/151. 500+ horas. Jugador: RED. Te vuela la cabeza." },
    ],
    en: [
      { speaker: "narrator", portrait: "", text: "You switch on the Game Boy… 151/151. 500+ hours. Player: RED. Mind = blown." },
    ],
  },
  clubnintendo: {
    es: [
      { speaker: "narrator", portrait: "", text: "Recogés unas viejas revistas Club Nintendo del piso. Hugo las conservó, llenas de trucos, secretos y noticias de videojuegos." },
    ],
    en: [
      { speaker: "narrator", portrait: "", text: "You pick up a few old Club Nintendo magazines from the floor. Hugo kept them, packed with cheat codes, secrets, and video game news." },
    ],
  },
  pumpitup: {
    es: [{ speaker: "narrator", portrait: "", text: "La vieja Pump It Up de Capitol. Las flechas brillan como si recordaran cada partida." }],
    en: [{ speaker: "narrator", portrait: "", text: "The old Pump It Up at Capitol. The arrows glow as if they remembered every game." }],
  },
  photos: {
    es: [{ speaker: "system", portrait: "mami", text: "Las fotos familiares muestran a Hugo niño, a Saulo riendo y una mesa llena. Mami escribió detrás: “que nunca falte casa”." }],
    en: [{ speaker: "system", portrait: "mami", text: "The family photos show young Hugo, laughing Saulo, and a full table. Mami wrote on the back: “may home never be missing.”" }],
  },
  rugLocked: {
    es: [{ speaker: "system", portrait: "hugo_calm", text: "La alfombra del tercer ojo brilla. Primero hay que encontrar a Chispita, Nube y Koda." }],
    en: [{ speaker: "system", portrait: "hugo_calm", text: "The third-eye rug glows. First Chispita, Nube, and Koda need to be found." }],
  },
  shrine: {
    es: [{ speaker: "system", portrait: "ataraxia", text: "Un santuario de empatía. Al respirar despacio, aparece un cristal cian: el señuelo de Axolux." }],
    en: [{ speaker: "system", portrait: "ataraxia", text: "An empathy shrine. Breathing slowly, a cyan crystal appears: Axolux's lure." }],
  },
  dreamIntro: {
    es: [{ speaker: "system", portrait: "hugo_calm", text: "El Mundo Onírico se abre. Psicología, estrellas y código respiran en el mismo cielo." }],
    en: [{ speaker: "system", portrait: "hugo_calm", text: "The Dreamworld opens. Psychology, stars, and code breathe in the same sky." }],
  },
  finaleHugo: {
    es: [
      { speaker: "hugo", portrait: "hugo_laugh", text: "Lo lograste. Todas las mascotas están aquí, y mi historia ya no está escondida." },
      { speaker: "hugo", portrait: "hugo", text: "Soy Hugo Arias, Shigeru: psicólogo, desarrollador y alguien que cree que la IA debe cuidar a las personas." },
      { speaker: "hugo", portrait: "hugo_calm", text: "Gracias por caminar este mundo. Si quieres seguir la conversación, visita shigeru.dev. La puerta sigue abierta." },
    ],
    en: [
      { speaker: "hugo", portrait: "hugo_laugh", text: "You did it. Every pet is here, and my story is no longer hidden." },
      { speaker: "hugo", portrait: "hugo", text: "I'm Hugo Arias, Shigeru: psychologist, developer, and someone who believes AI should care for people." },
      { speaker: "hugo", portrait: "hugo_calm", text: "Thank you for walking this world. If you want to keep talking, visit shigeru.dev. The door stays open." },
    ],
  },
};

export const choiceLabels: Record<Lang, Record<string, string>> = {
  es: {
    life: "¿Quién eres?",
    philosophy: "Tu filosofía",
    eye: "El tercer ojo",
    bye: "Hasta luego",
  },
  en: {
    life: "Who are you?",
    philosophy: "Your philosophy",
    eye: "The third eye",
    bye: "See you",
  },
};

export function agentHint(lang: Lang, agent: string, missing: string[], items: string[]): string {
  const none = lang === "es" ? "No falta ninguna mascota. Si el diario tiene al menos 8 memorias, vuelve al Mundo Onírico." : "No pets are missing. If the journal has at least 8 memories, return to the Dreamworld.";
  if (missing.length === 0) return none;
  const pet = missing[0];
  const hints: Record<string, { es: string; en: string }> = {
    tutuke: {
      es: "Tutuke está en la calle, cerca del apartamento. Lleva el hueso del estante junto a las camitas.",
      en: "Tutuke is on the street, near the apartment. Bring the bone from the shelf by the pet beds.",
    },
    sajani: {
      es: "Sajani ronda la puerta de Mami. Pide el plato casero en la cocina.",
      en: "Sajani wanders by Mami's door. Ask for the homemade dish in the kitchen.",
    },
    mew: {
      es: "Mew se esconde en el parque, entre arbustos. Neih tiene el puntero láser en Brossnet.",
      en: "Mew hides in the park bushes. Neih has the laser pointer at Brossnet.",
    },
    isis: {
      es: "Isis camina despacio por la acera. El puntero láser está junto a la PC de Hugo.",
      en: "Isis walks slowly along the sidewalk. The laser pointer is beside Hugo's PC.",
    },
    chispita: {
      es: "Chispita, el cachorro de la chica, está en el parque. Pide un plato a doña Tala.",
      en: "Chispita, the girl's puppy, is in the park. Ask doña Tala for a plate.",
    },
    nube: {
      es: "Nube, la otra gatita, está en el parque. Si el Churu ya se acabó, pídele otro a la tía Paola.",
      en: "Nube, the other kitten, is in the park. If the Churu is already gone, ask Tía Paola for another.",
    },
    koda: {
      es: "Koda está en la jaula colgada del árbol. Después de las cuatro mascotas, busca la llave en el arenero de Saulo.",
      en: "Koda is in the cage hanging from the tree. After the four pets, look for the key in Saulo's sandbox.",
    },
    axolux: {
      es: "Axolux nada en el Mundo Onírico. Dax te dará el disco que lo ayuda a acercarse.",
      en: "Axolux swims in the Dreamworld. Dax will give you the disc that helps it come closer.",
    },
    noctis: {
      es: "Noctis vigila el cielo onírico. Dash te dará la flecha de Pump It Up.",
      en: "Noctis watches the dream sky. Dash will give you the Pump It Up arrow.",
    },
    byte: {
      es: "Byte parpadea entre cristales. Orsy te dará el núcleo USB.",
      en: "Byte blinks among the crystals. Orsy will give you the USB core.",
    },
  };
  const line = hints[pet]?.[lang] ?? pet;
  const held = items.length
    ? lang === "es"
      ? ` Ahora llevas: ${items.join(", ")}.`
      : ` You currently hold: ${items.join(", ")}.`
    : lang === "es"
      ? " Tu bolsa aún está vacía."
      : " Your bag is still empty.";
  const voice: Record<string, { es: string; en: string }> = {
    sentinell: { es: "Sentinell reporta: ", en: "Sentinell reports: " },
    ataraxia: { es: "Ataraxia susurra: ", en: "Ataraxia whispers: " },
    aura: { es: "Aura lee el patrón: ", en: "Aura reads the pattern: " },
    kaikei: { es: "Kaikei ordena la lista: ", en: "Kaikei sorts the list: " },
  };
  return `${voice[agent]?.[lang] ?? ""}${line}${held}`;
}
