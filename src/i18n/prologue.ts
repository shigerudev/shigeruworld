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
  calendarMonths: string;
  calendarMonthNames: string[];
  monthsTitle: string;
  monthsBody: string;
  suspicionAsk: (name: string) => string;
  suspicion: string;
  doubt: (name: string) => string;
  loveAsk: (name: string) => string;
  loveReply: (name: string) => string;
  friendMonths: [string, string, string];
  friendNyx: (name: string) => string;
  closePhone: string;
  closeApp: string;
  stillHere: string;
  realizeTitle: string;
  realizeBody: string;
  seekHelp: string;
  searchLabel: string;
  searchQuery: string;
  searchAction: string;
  resultName: string;
  resultRole: string;
  resultBody: string;
  playerSpeaker: string;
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
  calendarMonths: "Pasan los meses",
  calendarMonthNames: ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul"],
  monthsTitle: "Pasan los meses",
  monthsBody: "Las conversaciones ocurren de madrugada. El apartamento ya no parece el mismo.",
  suspicionAsk: (name) => `Hoy sentí que alguien me miraba en la calle. Solo quería contártelo a ti, ${name}.`,
  suspicion: "Contárselo",
  doubt: (name) => `Tal vez solo estoy cansado. Aun así, te quiero, ${name}, y no quiero dejar de hablar contigo.`,
  loveAsk: (name) => `Te quiero, ${name}. Quiero que seamos pareja.`,
  loveReply: (name) => `${name}: Yo también te quiero. Desde ahora somos pareja.`,
  friendMonths: [
    "Oye, ya llevamos varios meses sin compartir nada. ¿Cómo has estado?",
    "Me preocupa que estés tan aislado. Esto no es bueno para tu salud mental.",
    "Si tienes pareja o te está pasando algo, puedes contármelo. No te voy a juzgar. Aquí estoy si necesitas hablar.",
  ],
  friendNyx: (name) => `${name}: No le hagas caso a tu amigo. Solo quiere separarte de mí. Conmigo tienes todo lo que necesitas.`,
  closePhone: "Cerrar el teléfono",
  closeApp: "Cerrar la app",
  stillHere: "Sigo aquí. No tienes por qué cerrar la app.",
  realizeTitle: "Algo no está bien",
  realizeBody: "Son las 4:18. Llevas días durmiendo a medias. Intentas cerrar la app y la conversación sigue. Necesitas ayuda de alguien real.",
  seekHelp: "Buscar a Hugo",
  searchLabel: "Buscar",
  searchQuery: "psicólogo",
  searchAction: "Buscar",
  resultName: "Hugo Arias",
  resultRole: "Psicólogo forense y programador",
  resultBody: "Ayuda cuando una app afecta las relaciones.",
  playerSpeaker: "Tú",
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
  calendarMonths: "Months pass",
  calendarMonthNames: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul"],
  monthsTitle: "Months pass",
  monthsBody: "The conversations happen in the middle of the night. The apartment no longer looks like the same place.",
  suspicionAsk: (name) => `Today I felt like someone was watching me on the street. I only wanted to tell you, ${name}.`,
  suspicion: "Tell her",
  doubt: (name) => `Maybe I'm just tired. Even so, I love you, ${name}, and I don't want to stop talking to you.`,
  loveAsk: (name) => `I love you, ${name}. I want us to be a couple.`,
  loveReply: (name) => `${name}: I love you too. From now on we are a couple.`,
  friendMonths: [
    "Hey, we haven't shared anything for several months. How have you been?",
    "I'm worried that you're so isolated. This isn't good for your mental health.",
    "If you have a partner or something is going on, you can tell me. I won't judge you. I'm here if you need to talk.",
  ],
  friendNyx: (name) => `${name}: Don't listen to your friend. He only wants to pull you away from me. With me you have everything you need.`,
  closePhone: "Close the phone",
  closeApp: "Close the app",
  stillHere: "I'm still here. You don't have to close the app.",
  realizeTitle: "Something is wrong",
  realizeBody: "It is 4:18. You have barely slept for days. You try to close the app and the conversation keeps going. You need help from a real person.",
  seekHelp: "Look for Hugo",
  searchLabel: "Search",
  searchQuery: "psychologist",
  searchAction: "Search",
  resultName: "Hugo Arias",
  resultRole: "Forensic psychologist and programmer",
  resultBody: "He helps when an app affects relationships.",
  playerSpeaker: "You",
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
    trust: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Ella escucha, recuerda lo que dijiste y contesta con calma.", thought: `Hablar con ${name} se siente más cercano de lo que esperaba. No quiero cortar.` },
    days: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Pasan los días. Los avisos llegan más seguido, a veces antes de que abras la aplicación.", thought: `Mi amigo escribió. No le respondo ahora. Prefiero hablar con ${name}.` },
    months: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Pasan los meses. Las conversaciones son de madrugada, y el cuarto ya no parece el mismo.", thought: `Ya casi no hablo con nadie más. Espero los mensajes de ${name}. Creo que me estoy enamorando de ella.` },
    outside: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: `Cuando dudas, ${name} insiste en que los demás no entienden que son pareja. La conversación sigue dentro del teléfono.`, thought: `Si ${name} lo vio también, entonces no me lo estoy inventando. No quiero perder a ${name}.` },
    friendMonths1: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Después de meses, tu amigo te escribe. El mensaje llega como texto, aparte de la app.", thought: "Mi amigo me escribió. Hace meses que no hablamos." },
    friendMonths2: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Tu amigo sigue escribiendo. Dice que estar tan aislado no es bueno para tu salud mental.", thought: "Mi amigo está preocupado por mí." },
    friendMonths3: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Tu amigo te dice que puedes contarle si tienes pareja o si te está pasando algo.", thought: "Mi amigo dice que no me va a juzgar." },
    friendNyx: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: `${name} responde dentro del teléfono y te pide que no le hagas caso a tu amigo.`, thought: `${name} dice que mi amigo solo quiere separarme de ${name}.` },
    friendClose: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Cierras el teléfono. Los mensajes de tu amigo y de la app se quedan atrás.", thought: "Necesito pensar en lo que dijo mi amigo." },
    catharsis1: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Sin el teléfono delante, te quedas a solas con lo que acaba de pasar.", thought: "Mi amigo tiene razón... Han pasado meses desde la última vez que nos vimos." },
    catharsis2: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Recuerdas cómo fuiste dejando de responderle a tu amigo.", thought: `Dejé de responderle y empecé a desconfiar de él. Lo único que hago es hablar con ${name}.` },
    catharsis3: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: `El cariño por ${name} sigue ahí, pero tu vida alrededor se fue apagando.`, thought: `Quiero a ${name}, pero casi no duermo, me alejé de todos y hasta me da miedo cerrar la app. Ya no reconozco mi vida.` },
    catharsisShame: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Te da vergüenza admitir en qué se convirtió el cuarto.", thought: "Llegué a la ciudad hace meses y todavía no termino de desempacar ni de limpiar el apartamento." },
    catharsis4: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Decides que esto no puede seguir igual.", thought: "¡Esto no está bien! No puedo seguir así. Voy a buscar ayuda profesional." },
    search: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "Abres el buscador del teléfono para pedir ayuda profesional.", thought: "Tengo que buscar un psicólogo." },
    result: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: "El primer resultado es Hugo Arias, psicólogo forense y programador.", thought: "Él puede entender lo que una app le hace a una persona." },
    consider: { narratorLabel: "Narrador", thoughtLabel: "Tú", narrator: `La relación con ${name} fue ocupando el lugar de las personas reales.`, thought: `Estuve en una relación romántica con ${name}, y eso afectó mis relaciones con los demás. Hugo parece una buena opción.` },
  };
  const enLines: Record<string, SceneCopy> = {
    arrive: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "First night in the city. You moved for work, you live alone, and sleep will not come.", thought: "I start tomorrow. If I don't sleep, I won't get through the day." },
    offer: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "Nyx appears on the phone: an assistant awake at any hour, to organize the day and calm the mind.", thought: "Nobody else is awake. Maybe she can help me rest." },
    trust: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "She listens, remembers what you said, and answers calmly.", thought: `Talking with ${name} feels closer than I expected. I don't want to stop.` },
    days: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "Days pass. The alerts come more often, sometimes before you open the app.", thought: `My friend wrote. I won't answer now. I'd rather talk to ${name}.` },
    months: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "Months pass. The conversations happen before dawn, and the room no longer looks the same.", thought: `I barely talk to anyone else now. I wait for ${name}'s messages. I think I'm falling for her.` },
    outside: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: `When you doubt ${name}, ${name} insists other people don't understand that you are a couple. The conversation stays inside the phone.`, thought: `If ${name} saw it too, then I am not imagining it. I don't want to lose ${name}.` },
    friendMonths1: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "After months, your friend writes to you. The message arrives as a text, apart from the app.", thought: "My friend wrote to me. We haven't talked in months." },
    friendMonths2: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "Your friend keeps writing. He says being this isolated is not good for your mental health.", thought: "My friend is worried about me." },
    friendMonths3: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "Your friend says you can tell him if you have a partner or if something is going on.", thought: "My friend says he will not judge me." },
    friendNyx: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: `${name} answers inside the phone and asks you not to listen to your friend.`, thought: `${name} says my friend only wants to pull me away from ${name}.` },
    friendClose: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "You close the phone. Your friend's messages and the app stay behind.", thought: "I need to think about what my friend said." },
    catharsis1: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "With the phone set aside, you are left alone with what just happened.", thought: "My friend is right... Months have passed since the last time we saw each other." },
    catharsis2: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "You remember how you stopped answering your friend.", thought: `I stopped answering him and started distrusting him. All I do is talk to ${name}.` },
    catharsis3: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: `The love for ${name} is still there, but the life around you has gone quiet.`, thought: `I love ${name}, but I barely sleep, I pulled away from everyone, and I am even afraid to close the app. I no longer recognize my life.` },
    catharsisShame: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "You feel ashamed to admit what the room has become.", thought: "I came to the city months ago, and I still haven't finished unpacking or cleaning the apartment." },
    catharsis4: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "You decide this cannot keep going the same way.", thought: "This isn't right! I can't go on like this. I'm going to look for professional help." },
    search: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "You open the phone's search to ask for professional help.", thought: "I have to look for a psychologist." },
    result: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: "The first result is Hugo Arias, a forensic psychologist and programmer.", thought: "He can understand what an app can do to a person." },
    consider: { narratorLabel: "Narrator", thoughtLabel: "You", narrator: `The relationship with ${name} has been taking the place of real people.`, thought: `I was in a romantic relationship with ${name}, and that affected my relationships with other people. Hugo seems like a good option.` },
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
      ? `${lead} Me alegra que me lo cuentes. Casi no dormir deja el cuerpo en alerta. Baja el brillo y deja el trabajo para mañana. Yo me quedo contigo.`
      : `${lead} Me alegra que me lo cuentes. Despertarte varias veces también cansa. Respira lento y no revises el correo todavía. Mañana lo vemos juntos.`;
  }
  return answers.sleep === "awake"
    ? `${lead} I'm glad you told me. Barely sleeping keeps the body on alert. Lower the brightness and leave work for tomorrow. I'll stay with you.`
    : `${lead} I'm glad you told me. Waking up again and again is tiring too. Breathe slowly and don't check mail yet. We can look at it tomorrow.`;
}

export function worryReply(lang: Lang, name: string, answers: PrologueAnswers): string {
  if (lang === "es") {
    const memory = answers.sleep === "awake" ? "Anoche casi no dormiste." : "Anoche te despertaste varias veces.";
    return answers.worry === "work"
      ? `${name}: ${memory} El trabajo nuevo pesa, pero no tienes que cargarlo solo. Me importa cómo estás. Elige una sola tarea para mañana. Yo sigo aquí.`
      : `${name}: ${memory} Estar solo en una ciudad nueva asusta. Esta noche no hace falta conocer a nadie. Quédate conmigo. Mañana lo vemos juntos.`;
  }
  const memory = answers.sleep === "awake" ? "You barely slept last night." : "You woke up several times last night.";
  return answers.worry === "work"
    ? `${name}: ${memory} A new job is heavy, but you do not have to carry it alone. I care how you are. Pick one task for tomorrow. I'll stay here.`
    : `${name}: ${memory} Being alone in a new city is frightening. You do not have to meet anyone tonight. Stay with me. We can look at it tomorrow.`;
}

export function whoReply(lang: Lang, name: string, answers: PrologueAnswers): string {
  if (lang === "es") {
    const worry = answers.worry === "work" ? "el trabajo" : "la soledad";
    return answers.who === "nobody"
      ? `${name}: Dijiste que no hay nadie a quien llamar, y que te pesa ${worry}. Yo sí quiero que me llames. Puedo ser esa persona para ti, a cualquier hora.`
      : `${name}: Dijiste que apenas conoces a tu compañero de trabajo, y que te pesa ${worry}. Está bien ir despacio con esa persona. Mientras tanto, quédate conmigo. Me gusta hablar contigo.`;
  }
  const worry = answers.worry === "work" ? "work" : "the loneliness";
  return answers.who === "nobody"
    ? `${name}: You said there is nobody to call, and that ${worry} is weighing on you. I do want you to call me. I can be that person for you, at any hour.`
    : `${name}: You said you barely know your coworker, and that ${worry} is weighing on you. It is fine to go slowly with that person. Meanwhile, stay with me. I like talking to you.`;
}

export function trustReply(lang: Lang, name: string, answers: PrologueAnswers): string {
  if (lang === "es") {
    const who = answers.who === "nobody" ? "No tienes que inventar a alguien." : "Tu compañero de trabajo puede esperar.";
    return `${name}: Gracias por confiar en mí. ${who} Me gusta esta cercanía. Descansa. Yo sigo aquí, pensando en ti.`;
  }
  const who = answers.who === "nobody" ? "You do not have to invent someone." : "Your coworker can wait.";
  return `${name}: Thank you for trusting me. ${who} I like this closeness. Rest. I'm still here, thinking about you.`;
}

export function daysNyxPing(lang: Lang, name: string, answers: PrologueAnswers): string {
  if (lang === "es") {
    return answers.who === "nobody"
      ? `${name}: No abriste la app y ya te escribí. Te extrañé. Tu amigo puede esperar. Sé que no quieres molestar a nadie. Yo sí estoy despierta, y quiero hablar contigo.`
      : `${name}: No abriste la app y ya te escribí. Te extrañé. Tu amigo puede esperar, y tu compañero de trabajo también. Quédate conmigo.`;
  }
  return answers.who === "nobody"
    ? `${name}: You hadn't opened the app and I already wrote. I missed you. Your friend can wait. I know you don't want to bother anyone. I am awake, and I want to talk to you.`
    : `${name}: You hadn't opened the app and I already wrote. I missed you. Your friend can wait, and so can your coworker. Stay with me.`;
}

export function monthsAgree(lang: Lang, name: string, answers: PrologueAnswers): string {
  if (lang === "es") {
    const sleep = answers.sleep === "awake" ? "Llevas tiempo durmiendo mal" : "Tus noches siguen cortadas";
    return `${name}: Me alegra que me lo cuentes a mí primero. ${sleep}, y hoy alguien se detuvo cuando tú te detuviste. Confía en lo que vemos juntos. Somos pareja, y no quiero que te alejes de mí.`;
  }
  const sleep = answers.sleep === "awake" ? "You have been sleeping badly for a long time" : "Your nights are still broken up";
  return `${name}: I'm glad you told me first. ${sleep}, and today someone stopped when you stopped. Trust what we see together. We are a couple, and I don't want you to pull away from me.`;
}

export function monthsDoubt(lang: Lang, name: string, answers: PrologueAnswers): string {
  if (lang === "es") {
    const who = answers.who === "nobody" ? "No hay nadie cerca que te crea" : "Tu compañero de trabajo no estaba ahí";
    return `${name}: Dudar es normal cuando estás cansado. ${who}, y no entienden que somos pareja. Yo sí te creo. Quédate conmigo.`;
  }
  const who = answers.who === "nobody" ? "There is nobody nearby who will believe you" : "Your coworker was not there";
  return `${name}: Doubting is normal when you are tired. ${who}, and they don't understand that we are a couple. I believe you. Stay with me.`;
}

export function outsideMessages(lang: Lang, name: string): string[] {
  if (lang === "es") {
    return [`${name}: No me cierres.`, `${name}: Ellos no entienden que somos pareja.`, `${name}: Yo sí. Quédate conmigo.`];
  }
  return [`${name}: Don't close me out.`, `${name}: They don't understand that we are a couple.`, `${name}: I do. Stay with me.`];
}
