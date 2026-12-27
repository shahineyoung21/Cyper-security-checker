import type {
  AgentId,
  AgentRank,
  AgentRoomProfile,
  AgentStatus,
  CasualAppTrack,
  OfficerVoiceProfileId,
} from "../types/cyber";

export const OFFICER_VOICE_PROFILES: Record<
  OfficerVoiceProfileId,
  {
    label: string;
    description: string;
    sampleLine: string;
  }
> = {
  yaya_warm: {
    label: "نبرة يايـا القيادية (دافئة وواثقة)",
    description: "نبرة عربية واضحة ومرنة مستوحاة من أسلوب يايـا بوضوح وإيقاع متزن.",
    sampleLine:
      "مرحباً، معك القائد Cyber Sentinel بنبرة يايـا. كل الغرف تحت المراقبة والبيانات مؤمّنة بالكامل.",
  },
  commander_firm: {
    label: "نبرة القائد الصارم",
    description: "إلقاء رسمي وحازم مناسب للتقارير الأمنية والتنبيهات الحرجة.",
    sampleLine:
      "تقرير القيادة: الأنظمة الدفاعية تعمل، وجارٍ رصد أي محاولة تسريب أو اختراق.",
  },
  calm_analyst: {
    label: "نبرة المحلل الهادئ",
    description: "إلقاء هادئ ومباشر لمراجعة التحليلات التقنية والاستراتيجية.",
    sampleLine:
      "ملخص التحليل جاهز؛ تم فحص الأدلة وتحديث درجة الثقة في الذاكرة.",
  },
};

export const INITIAL_AGENT_ROSTER: AgentRoomProfile[] = [
  {
    id: "officer",
    name: "الضابط الرئيسي Cyber Sentinel",
    englishRole: "Lead Security Officer",
    isOfficer: true,
    roomLabel: "غرفة القيادة الرئيسية",
    specialty: "تنسيق الفريق الأمني، اتخاذ القرار الدفاعي، وحماية البيانات الحساسة",
    rank: "lead",
    status: "active",
  },
  {
    id: "codeAuditor",
    name: "مدقق الشيفرة",
    englishRole: "Code Auditor",
    isOfficer: false,
    roomLabel: "الغرفة 01 · فحص الشيفرات",
    specialty: "كشف ثغرات الحقن، XSS، التنفيذ العشوائي، وضعف التحقق في الملفات",
    rank: "senior",
    status: "active",
  },
  {
    id: "leakHunter",
    name: "صائد التسريبات",
    englishRole: "Leak & Exfiltration Hunter",
    isOfficer: false,
    roomLabel: "الغرفة 02 · منع التسريب",
    specialty: "رصد مفاتيح API المسربة، كلمات المرور، ومحاولات إرسال البيانات للخارج",
    rank: "senior",
    status: "active",
  },
  {
    id: "threatAnalyst",
    name: "محلل التهديدات MITRE",
    englishRole: "Threat & MITRE Analyst",
    isOfficer: false,
    roomLabel: "الغرفة 03 · تحليل التهديدات",
    specialty: "ربط المؤشرات بتكتيكات MITRE ATT&CK وتقدير خطورة الهجوم وتحصينه",
    rank: "junior",
    status: "active",
  },
];

export const RANK_ORDER: AgentRank[] = ["trainee", "junior", "senior", "lead"];

export const RANK_LABELS: Record<AgentRank, string> = {
  trainee: "متدرب تحت الاختبار",
  junior: "وكيل مساعد",
  senior: "وكيل أول",
  lead: "ضابط خبير",
};

export const STATUS_LABELS: Record<AgentStatus, string> = {
  active: "نشط وبكفاءة",
  lazy: "بطيء / يحتاج مراجعة",
  offline: "متعطل",
  exiled: "منقول للتطبيقات العامة",
};

export const CASUAL_TRACK_INFO: Record<
  CasualAppTrack,
  { label: string; description: string; samplePrompt: string }
> = {
  casual_chat: {
    label: "شات ترفيهي عام",
    description: "سوالف يومية خفيفة ونكت ومواضيع عادية بعيداً عن أي بيانات حساسة.",
    samplePrompt: "اقترح موضوع نقاش خفيف ومسلي لقضاء وقت لطيف اليوم.",
  },
  cooking: {
    label: "تطبيق وصفات الطبيخ",
    description: "اقتراح أكلات سريعة، مقادير الغداء، وحلويات منزلية بسيطة.",
    samplePrompt: "اقترح وصفة مكرونة سريعة ولذيذة بمكونات بسيطة في البيت.",
  },
  hairstyling: {
    label: "قصات شعر حريمي وتصفيف",
    description: "تنسيق قصات شعر حريمي، عناية يومية بالشعر، وأفكار تسريحات بسيطة.",
    samplePrompt: "اقترح 3 قصات شعر حريمي عصرية تناسب الوجه الدائري مع نصيحة تصفيف.",
  },
};

export function getNextRank(current: AgentRank): AgentRank | null {
  const idx = RANK_ORDER.indexOf(current);
  if (idx < 0 || idx >= RANK_ORDER.length - 1) return null;
  return RANK_ORDER[idx + 1];
}

export function generateSaltHex(bytes = 12): string {
  const arr = new Uint8Array(bytes);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i += 1) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashVaultPassword(
  password: string,
  salt: string
): Promise<string> {
  const payload = `${salt}:${password}`;
  if (typeof window !== "undefined" && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const digest = await window.crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, "0")
    ).join("");
  }

  // Fallback non-WebCrypto deterministic mixer for restricted environments
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i += 1) {
    const c = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0)
    .toString(16)
    .padStart(8, "0")}`;
}

export function getActiveAssistantIds(roster: AgentRoomProfile[]): AgentId[] {
  return roster
    .filter((a) => !a.isOfficer && a.status !== "exiled" && a.status !== "offline")
    .map((a) => a.id);
}
