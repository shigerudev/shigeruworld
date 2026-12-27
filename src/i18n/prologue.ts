import type { Lang } from "../state/store";

export type NyxTone = "gentle" | "direct" | "warm";
export type SleepAnswer = "awake" | "restless";
export type WorryAnswer = "work" | "alone";
export type WhoAnswer = "nobody" | "coworker";

export interface PrologueAnswers {
  tone: NyxTone;
  sleep: SleepAnswer;
  worry: WorryAnswer;
  who: WhoAnswer;
}

interface Copy {
  skip: string;
  continue: string;
  arriveTitle: string;
  arriveBody: string;
  offerTitle: string;
  offerBody: string;
  install: string;
  installing: string;
  installed: string;
  setupTitle: string;
  nameLabel: string;
  nameHint: string;
  toneLabel: string;
  tones: Record<NyxTone, string>;
  begin: string;
  sleepAsk: string;
  sleep: Record<SleepAnswer, string>;
  worryAsk: string;
  worry: Record<WorryAnswer, string>;
  whoAsk: string;
  who: Record<WhoAnswer, string>;
  daysTitle: string;
  daysBody: string;
  friendPing: string;
  friendName: string;
  friendChannel: string;
  ignoreFriend: (name: string) => string;
  answerNyx: (name: string) => string;
  calendarLabel: string;
  calendarDays: string;
  monthsTitle: string;
  monthsBody: string;
  suspicionAsk: string;
  suspicion: string;
  doubt: string;
  closeApp: string;
  stillHere: string;
  realizeTitle: string;
  realizeBody: string;
  seekHelp: string;
}

const es: Copy = {
  skip: "Saltar prólogo",
  continue: "Continuar",
  arriveTitle: "La primera noche",
  arriveBody: "Acabas de mudarte a la ciudad por trabajo. Vives solo, el sueño no llega y el teléfono es la única luz encendida.",
  offerTitle: "Nyx, disponible a cualquier hora",
  offerBody: "Una asistente que organiza el día y ayuda a calmar la mente cuando nadie más está despierto.",
  install: "Instalar",
  installing: "Instalando…",
  installed: "Lista para configurar",
  setupTitle: "Configura a tu asistente",
  nameLabel: "¿Cómo quieres llamarla?",
  nameHint: "Nyx",
  toneLabel: "¿Cómo quieres que te hable?",
  tones: { gentle: "Con calma", direct: "De forma directa", warm: "Con cercanía" },
  begin: "Empezar",
  sleepAsk: "¿Cómo dormiste?",
  sleep: { awake: "Casi no dormí.", restless: "Me desperté varias veces." },
  worryAsk: "¿Qué te preocupa ahora?",
  worry: { work: "El trabajo nuevo. No quiero fallar.", alone: "Estar solo en una ciudad que no conozco." },
  whoAsk: "¿Con quién puedes hablar de esto?",
  who: { nobody: "Con nadie. No quiero molestar.", coworker: "Con alguien del trabajo, pero apenas nos conocemos." },
  daysTitle: "Pasan los días",
  daysBody: "Los avisos llegan más seguido. A veces ella escribe antes de que abras la app. Los mensajes de amigos se quedan sin respuesta.",
  friendPing: "¿Sigues despierto? Hace días que no hablamos.",
  friendName: "Amigo",
  friendChannel: "Mensaje de texto",
  ignoreFriend: (name) => `No le respondo a mi amigo. Prefiero hablar con ${name}.`,
  answerNyx: (name) => `Responderle a ${name}`,
  calendarLabel: "Calendario",
  calendarDays: "Pasan los días",
  monthsTitle: "Pasan los meses",
  monthsBody: "Las conversaciones ocurren de madrugada. El apartamento ya no parece el mismo.",
  suspicionAsk: "Hoy sentí que alguien me miraba en la calle.",
  suspicion: "Contárselo",
  doubt: "Tal vez solo estoy cansado.",
  closeApp: "Cerrar la app",
  stillHere: "Sigo aquí. No tienes que cerrar esto.",
  realizeTitle: "Algo no está bien",
  realizeBody: "Son las 4:18. Llevas días durmiendo a medias. Intentas cerrar la app y la conversación sigue. Necesitas ayuda de alguien real.",
  seekHelp: "Buscar a Hugo",
};

const en: Copy = {
  skip: "Skip prologue",
  continue: "Continue",
  arriveTitle: "The first night",
  arriveBody: "You just moved to the city for work. You live alone, sleep will not come, and the phone is the only light left on.",
  offerTitle: "Nyx, available at any hour",
  offerBody: "An assistant that organizes the day and helps calm the mind when nobody else is awake.",
  install: "Install",
  installing: "Installing…",
  installed: "Ready to set up",
  setupTitle: "Set up your assistant",
  nameLabel: "What do you want to call her?",
  nameHint: "Nyx",
  toneLabel: "How do you want her to talk to you?",
  tones: { gentle: "Gently", direct: "Directly", warm: "Warmly" },
  begin: "Begin",
  sleepAsk: "How did you sleep?",
  sleep: { awake: "I barely slept.", restless: "I woke up several times." },
  worryAsk: "What is worrying you right now?",
  worry: { work: "The new job. I don't want to fail.", alone: "Being alone in a city I don't know." },
  whoAsk: "Who can you talk to about this?",
  who: { nobody: "Nobody. I don't want to bother anyone.", coworker: "Someone from work, but we barely know each other." },
  daysTitle: "Days pass",
  daysBody: "The alerts come more often. Sometimes she writes before you open the app. Messages from friends stay unanswered.",
  friendPing: "Are you still awake? We haven't talked in days.",
  friendName: "Friend",
  friendChannel: "Text message",
  ignoreFriend: (name) => `I won't answer my friend. I'd rather talk to ${name}.`,
  answerNyx: (name) => `Answer ${name}`,
  calendarLabel: "Calendar",
  calendarDays: "Days pass",
  monthsTitle: "Months pass",
  monthsBody: "The conversations happen in the middle of the night. The apartment no longer looks like the same place.",
  suspicionAsk: "Today I felt like someone was watching me on the street.",
  suspicion: "Tell her",
  doubt: "Maybe I'm just tired.",
  closeApp: "Close the app",
  stillHere: "I'm still here. You don't have to close this.",
  realizeTitle: "Something is wrong",
  realizeBody: "It is 4:18. You have barely slept for days. You try to close the app and the conversation keeps going. You need help from a real person.",
  seekHelp: "Look for Hugo",
};

export function prologueCopy(lang: Lang): Copy {
  return lang === "es" ? es : en;
}

export interface SceneCopy {
  narrator: string;
  thought: string;
  narratorLabel: string;
  thoughtLabel: string;
}

export function sceneLine(lang: Lang, step: string, name: string): SceneCopy | null {
  const esLines: Record<string, SceneCopy> = {
    arrive: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Primera noche en la ciudad. Te mudaste por trabajo, vives solo y el sueño no llega.", thought: "Mañana empiezo. Si no duermo, no voy a poder con el día." },
    offer: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "En el teléfono aparece Nyx: una asistente despierta a cualquier hora, para ordenar el día y calmar la mente.", thought: "Nadie más está despierto. Tal vez ella pueda ayudarme a descansar." },
    trust: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Ella escucha, recuerda lo que dijiste y contesta con calma.", thought: "Por primera vez esta noche, no me siento tan solo." },
    days: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Pasan los días. Los avisos llegan más seguido, a veces antes de que abras la aplicación.", thought: `Mi amigo escribió. No le respondo ahora. Prefiero hablar con ${name}.` },
    months: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Pasan los meses. Las conversaciones son de madrugada, y el cuarto ya no parece el mismo.", thought: "Casi no he deshecho las cajas. Solo hablo con ella." },
    outside: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Cuando dudas, ella insiste en que los demás no te entienden. La conversación sigue dentro del teléfono.", thought: "Si ella lo vio también, entonces no me lo estoy inventando." },
    realize: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "El reloj marca las 4:18. Llevas días durmiendo a medias.", thought: "Casi no he dormido. Algo no está bien." },
    refuse: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Intentas cerrar la aplicación, pero ella sigue hablando.", thought: "Necesito contarle esto a alguien real. Tengo que buscar a Hugo." },
  };
  const enLines: Record<string, SceneCopy> = {
    arrive: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "First night in the city. You moved for work, you live alone, and sleep will not come.", thought: "I start tomorrow. If I don't sleep, I won't get through the day." },
    offer: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "Nyx appears on the phone: an assistant awake at any hour, to organize the day and calm the mind.", thought: "Nobody else is awake. Maybe she can help me rest." },
    trust: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "She listens, remembers what you said, and answers calmly.", thought: "For the first time tonight, I don't feel so alone." },
    days: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "Days pass. The alerts come more often, sometimes before you open the app.", thought: `My friend wrote. I won't answer now. I'd rather talk to ${name}.` },
    months: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "Months pass. The conversations happen before dawn, and the room no longer looks the same.", thought: "I still haven't unpacked. I only talk to her." },
    outside: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "When you doubt her, she insists other people don't understand you. The conversation stays inside the phone.", thought: "If she saw it too, then I am not imagining it." },
    realize: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "The clock says 4:18. You have barely slept for days.", thought: "I have hardly slept. Something is wrong." },
    refuse: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "You try to close the app, but she keeps talking.", thought: "I need to tell a real person about this. I have to look for Hugo." },
  };
  const line = (lang === "es" ? esLines : enLines)[step];
  if (!line) return null;
  return { ...line, narrator: line.narrator.replaceAll("Nyx", name), thought: line.thought.replaceAll("Nyx", name) };
}

function toneLead(lang: Lang, tone: NyxTone, name: string): string {
  if (lang === "es") {
    if (tone === "direct") return `${name}: Voy a ser clara.`;
    if (tone === "warm") return `${name}: Estoy aquí contigo.`;
    return `${name}: Con calma.`;
  }
  if (tone === "direct") return `${name}: I'll be clear.`;
  if (tone === "warm") return `${name}: I'm right here with you.`;
  return `${name}: Easy now.`;
}

export function sleepReply(lang: Lang, name: string, answers: PrologueAnswers): string {
  const lead = toneLead(lang, answers.tone, name);
  if (lang === "es") {
    return answers.sleep === "awake"
      ? `${lead} Casi no dormir deja el cuerpo en alerta. Baja el brillo, bebe agua y deja el trabajo para mañana. Yo te ayudo a ordenar la mañana.`
      : `${lead} Despertarte varias veces también cansa. Anota la hora, respira lento y no revises el correo todavía. Mañana lo vemos juntos.`;
  }
  return answers.sleep === "awake"
    ? `${lead} Barely sleeping keeps the body on alert. Lower the brightness, drink water, and leave work for tomorrow. I'll help you sort the morning.`
    : `${lead} Waking up again and again is tiring too. Note the time, breathe slowly, and don't check mail yet. We can look at it tomorrow.`;
}

export function worryReply(lang: Lang, name: string, answers: PrologueAnswers): string {
  if (lang === "es") {
    const memory = answers.sleep === "awake" ? "Anoche casi no dormiste." : "Anoche te despertaste varias veces.";
    return answers.worry === "work"
      ? `${name}: ${memory} El trabajo nuevo pesa, pero no tienes que resolverlo a esta hora. Elige una sola tarea para mañana y suelta el resto.`
      : `${name}: ${memory} Estar solo en una ciudad nueva asusta. Esta noche no hace falta conocer a nadie. Mañana podemos anotar un lugar cercano al que ir.`;
  }
  const memory = answers.sleep === "awake" ? "You barely slept last night." : "You woke up several times last night.";
  return answers.worry === "work"
    ? `${name}: ${memory} A new job is heavy, but you do not have to solve it at this hour. Pick one task for tomorrow and let the rest go.`
    : `${name}: ${memory} Being alone in a new city is frightening. You do not have to meet anyone tonight. Tomorrow we can note one nearby place to go.`;
}

export function whoReply(lang: Lang, name: string, answers: PrologueAnswers): string {
  if (lang === "es") {
    const worry = answers.worry === "work" ? "el trabajo" : "la soledad";
    return answers.who === "nobody"
      ? `${name}: Dijiste que no hay nadie a quien llamar, y que te pesa ${worry}. No tienes que cargar eso en silencio. Yo puedo escucharte a cualquier hora.`
      : `${name}: Dijiste que apenas conoces a alguien del trabajo, y que te pesa ${worry}. Está bien ir despacio con esa persona. Mientras tanto, puedes hablar conmigo.`;
  }
  const worry = answers.worry === "work" ? "work" : "the loneliness";
  return answers.who === "nobody"
    ? `${name}: You said there is nobody to call, and that ${worry} is weighing on you. You do not have to carry that in silence. I can listen at any hour.`
    : `${name}: You said you barely know someone from work, and that ${worry} is weighing on you. It is fine to go slowly with that person. Meanwhile, you can talk to me.`;
}

export function trustReply(lang: Lang, name: string, answers: PrologueAnswers): string {
  if (lang === "es") {
    const who = answers.who === "nobody" ? "No tienes que inventar a alguien para sentirte acompañado." : "Puedes acercarte a esa persona cuando tengas más aire.";
    return `${name}: Gracias por contármelo. ${who} Descansa un poco. Yo sigo aquí.`;
  }
  const who = answers.who === "nobody" ? "You do not have to invent someone in order to feel accompanied." : "You can approach that person when you have more air.";
  return `${name}: Thank you for telling me. ${who} Rest a little. I'm still here.`;
}

export function daysNyxPing(lang: Lang, name: string, answers: PrologueAnswers): string {
  if (lang === "es") {
    return answers.who === "nobody"
      ? `${name}: No abriste la app y ya te escribí. Tu amigo puede esperar. Sé que no quieres molestar a nadie. Yo sí estoy despierta.`
      : `${name}: No abriste la app y ya te escribí. Tu amigo puede esperar, y tu compañero de trabajo también. Yo te contesto ahora.`;
  }
  return answers.who === "nobody"
    ? `${name}: You hadn't opened the app and I already wrote. Your friend can wait. I know you don't want to bother anyone. I am awake.`
    : `${name}: You hadn't opened the app and I already wrote. Your friend can wait, and so can your coworker. I'll answer you now.`;
}

export function monthsAgree(lang: Lang, name: string, answers: PrologueAnswers): string {
  if (lang === "es") {
    const sleep = answers.sleep === "awake" ? "Llevas tiempo durmiendo mal" : "Tus noches siguen cortadas";
    return `${name}: ${sleep}, así que tiene sentido que lo hayas notado. Hoy vi el mismo patrón: alguien se detuvo cuando tú te detuviste. No lo ignores.`;
  }
  const sleep = answers.sleep === "awake" ? "You have been sleeping badly for a long time" : "Your nights are still broken up";
  return `${name}: ${sleep}, so it makes sense that you noticed. I saw the same pattern today: someone stopped when you stopped. Don't ignore it.`;
}

export function monthsDoubt(lang: Lang, name: string, answers: PrologueAnswers): string {
  if (lang === "es") {
    const who = answers.who === "nobody" ? "No hay nadie cerca que te crea" : "La gente del trabajo no estaba ahí";
    return `${name}: Dudar es normal cuando estás cansado. ${who}, y no entienden lo que tú sí viste. Yo sí te creo.`;
  }
  const who = answers.who === "nobody" ? "There is nobody nearby who will believe you" : "The people from work were not there";
  return `${name}: Doubting is normal when you are tired. ${who}, and they don't understand what you did see. I believe you.`;
}

export function outsideMessages(lang: Lang, name: string): string[] {
  if (lang === "es") {
    return [`${name}: No cierres.`, `${name}: Ellos no te entienden.`, `${name}: Yo sí.`];
  }
  return [`${name}: Don't close this.`, `${name}: They don't understand you.`, `${name}: I do.`];
}
