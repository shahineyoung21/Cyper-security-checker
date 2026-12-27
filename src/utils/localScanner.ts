import type {
  LinkHeuristicFinding,
  LocalFinding,
  ScannedFileItem,
  Severity,
} from "../types/cyber";

const URL_SHORTENERS = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "goo.gl",
  "is.gd",
  "cutt.ly",
  "rebrand.ly",
  "shorturl.at",
]);

const RISKY_TLDS = [
  ".zip",
  ".mov",
  ".xyz",
  ".top",
  ".click",
  ".gq",
  ".tk",
  ".ml",
  ".cf",
  ".work",
  ".support",
];

export function normalizeArabicText(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .toLowerCase();
}

export function analyzeMessageLinks(text: string): LinkHeuristicFinding[] {
  const matches = text.match(/https?:\/\/[^\s<>"']+/gi) || [];
  const uniqueUrls = Array.from(new Set(matches)).slice(0, 6);

  return uniqueUrls.map((rawUrl) => {
    const flags: string[] = [];
    let parsed: URL | null = null;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return {
        url: rawUrl,
        flags: ["رابط غير صالح التركيب"],
        riskLevel: "suspicious",
      };
    }

    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol === "http:") flags.push("اتصال غير مشفر (بدون HTTPS)");
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
      flags.push("الرابط يستخدم عنوان IP مباشر بدل اسم نطاق موثوق");
    }
    if (host.includes("xn--")) {
      flags.push("اسم نطاق Punycode قد يخفي تقليد حروف");
    }
    if (rawUrl.includes("@")) {
      flags.push("يحتوي على الرمز @ لتمويه الوجهة الحقيقية");
    }
    if (host.split(".").length > 4) {
      flags.push("عدد مفرط من النطاقات الفرعية (Subdomains)");
    }
    if (URL_SHORTENERS.has(host)) {
      flags.push("رابط مختصر يخفي الوجهة الفعلية");
    }
    if (RISKY_TLDS.some((tld) => host.endsWith(tld))) {
      flags.push("امتداد نطاق شائع الاستخدام في حملات التصيد");
    }
    if (
      /(login|verify|secure|update|account|wallet|bank)/i.test(host) &&
      host.split(".").length > 2
    ) {
      flags.push("كلمات حساسة داخل نطاق فرعي مشبوه");
    }

    const riskLevel: LinkHeuristicFinding["riskLevel"] =
      flags.length >= 2 ? "high" : flags.length === 1 ? "suspicious" : "safe";

    return { url: rawUrl, flags, riskLevel };
  });
}

interface ScanRule {
  id: string;
  title: string;
  severity: Severity;
  mitreTactic: string;
  pattern: RegExp;
  recommendation: string;
}

const STATIC_RULES: ScanRule[] = [
  {
    id: "SEC-KEY-GOOGLE",
    title: "مفتاح Google / Gemini API مكشوف",
    severity: "critical",
    mitreTactic: "Credential Access (TA0006)",
    pattern: /AIza[0-9A-Za-z_-]{30,}/,
    recommendation: "انقل المفتاح فوراً إلى متغيرات البيئة على الخادم (process.env) وألغِ المفتاح المسرب.",
  },
  {
    id: "SEC-KEY-OPENAI",
    title: "مفتاح OpenAI API مكشوف",
    severity: "critical",
    mitreTactic: "Credential Access (TA0006)",
    pattern: /sk-(?:proj-|live-|test-)?[0-9A-Za-z_-]{20,}/,
    recommendation: "احذف المفتاح من الشيفرة وأصدر مفتاحاً جديداً داخل الخادم فقط.",
  },
  {
    id: "SEC-KEY-GITHUB",
    title: "رمز وصول GitHub شخصي مكشوف",
    severity: "critical",
    mitreTactic: "Credential Access (TA0006)",
    pattern: /gh[pousr]_[0-9A-Za-z]{24,}/,
    recommendation: "ألغِ التوكن فوراً من إعدادات GitHub واستخدم Secrets محمية.",
  },
  {
    id: "SEC-KEY-AWS",
    title: "معرف مفتاح AWS Access Key مكشوف",
    severity: "critical",
    mitreTactic: "Credential Access (TA0006)",
    pattern: /AKIA[0-9A-Z]{16}/,
    recommendation: "قم بتدوير مفاتيح IAM واستخدام أدوار مؤقتة بدلاً من المفاتيح الثابتة.",
  },
  {
    id: "SEC-PRIVATE-KEY",
    title: "مفتاح تشفير خاص (Private Key) مضمّن",
    severity: "critical",
    mitreTactic: "Credential Access (TA0006)",
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/,
    recommendation: "أزل المفتاح الخاص من المستودع فوراً ولا تخزن مفاتيح خاصة داخل ملفات التطبيق.",
  },
  {
    id: "SEC-SHELL-EXEC",
    title: "تنفيذ أوامر نظام غير آمن (Command Injection Risk)",
    severity: "high",
    mitreTactic: "Execution (TA0002)",
    pattern:
      /(?:shell\s*=\s*True|shell\s*:\s*true|child_process\.(?:exec|execSync)|os\.system\s*\(|eval\s*\(|new\s+Function\s*\()/,
    recommendation: "تجنب eval و shell=True واستخدم دوال آمنة بمصفوفة معاملات دون تمرير مدخلات غير موثوقة.",
  },
  {
    id: "SEC-XSS-SINK",
    title: "نقطة حقن DOM محتملة (XSS)",
    severity: "high",
    mitreTactic: "Initial Access / Execution (TA0001)",
    pattern:
      /(?:\.innerHTML\s*=|\.outerHTML\s*=|document\.write\s*\(|dangerouslySetInnerHTML)/,
    recommendation: "استبدل الحقن المباشر للـ HTML بربط نصي آمن عبر React JSX أو textContent.",
  },
  {
    id: "SEC-EXFIL-COMMAND",
    title: "نمط سحب بيانات أو تحميل وتنفيذ عن بُعد",
    severity: "high",
    mitreTactic: "Exfiltration (TA0010)",
    pattern:
      /(?:curl\s+[^|\n]+\|\s*(?:sh|bash)|wget\s+[^|\n]+\|\s*(?:sh|bash)|powershell(?:\.exe)?\s+.*-enc)/i,
    recommendation: "افحص السكربت بالكامل وامنع تنفيذ أي تعليمات برمجية محملة مباشرة من الإنترنت.",
  },
  {
    id: "SEC-SQL-CONCAT",
    title: "احتمال حقن SQL عبر دمج النصوص",
    severity: "medium",
    mitreTactic: "Initial Access (TA0001)",
    pattern:
      /(?:SELECT|INSERT|UPDATE|DELETE)\s+.{0,80}(?:\+\s*[a-zA-Z_$]|`\s*\$\{|\bf["'].*\{)/i,
    recommendation: "استخدم الاستعلامات المعلّمة (Parameterized Queries) بدلاً من دمج المتغيرات.",
  },
  {
    id: "SEC-INSECURE-HTTP",
    title: "اتصال غير مشفر عبر HTTP أو تجاهل شهادات TLS",
    severity: "medium",
    mitreTactic: "Collection / Credential Access (TA0009)",
    pattern: /(?:verify\s*=\s*False|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*["']?0)/,
    recommendation: "فعّل التحقق الصارم من شهادات TLS/SSL واستخدم HTTPS دائماً.",
  },
];

const TEXT_EXTENSIONS = new Set([
  ".txt", ".md", ".json", ".js", ".jsx", ".ts", ".tsx", ".py", ".rb", ".go",
  ".java", ".kt", ".swift", ".c", ".cpp", ".h", ".cs", ".php", ".html", ".htm",
  ".css", ".scss", ".yml", ".yaml", ".xml", ".sql", ".sh", ".bash", ".zsh",
  ".ps1", ".env", ".ini", ".cfg", ".conf", ".toml", ".lock", ".log", ".csv",
  ".gitignore", ".dockerfile",
]);

const MEDIA_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

function isTextFile(file: File): boolean {
  if (file.type.startsWith("text/")) return true;
  if (
    file.type === "application/json" ||
    file.type === "application/javascript" ||
    file.type === "application/xml" ||
    file.type === "application/x-yaml"
  ) {
    return true;
  }
  const lower = file.name.toLowerCase();
  if (lower.startsWith(".env") || lower === "dockerfile" || lower === "makefile") {
    return true;
  }
  const dotIdx = lower.lastIndexOf(".");
  if (dotIdx >= 0 && TEXT_EXTENSIONS.has(lower.slice(dotIdx))) {
    return true;
  }
  return false;
}

function maskSensitiveExcerpt(line: string): string {
  return line
    .trim()
    .slice(0, 140)
    .replace(/(AIza[0-9A-Za-z_-]{6})[0-9A-Za-z_-]+/g, "$1***[REDACTED]")
    .replace(/(sk-(?:proj-|live-|test-)?[0-9A-Za-z_-]{4})[0-9A-Za-z_-]+/g, "$1***[REDACTED]")
    .replace(/(gh[pousr]_[0-9A-Za-z]{4})[0-9A-Za-z]+/g, "$1***[REDACTED]");
}

export function scanTextContent(
  filePath: string,
  content: string
): LocalFinding[] {
  const findings: LocalFinding[] = [];
  const lowerName = filePath.toLowerCase();

  if (
    lowerName.endsWith(".env") ||
    lowerName.includes("/.env.") ||
    lowerName.endsWith(".pem") ||
    lowerName.endsWith(".key")
  ) {
    findings.push({
      id: `${filePath}-env`,
      ruleId: "SEC-SENSITIVE-FILE",
      title: "ملف أسرار أو مفاتيح حساس",
      severity: "high",
      filePath,
      excerpt: filePath,
      mitreTactic: "Credential Access (TA0006)",
      recommendation:
        "تأكد من عدم رفع ملفات .env أو المفاتيح الخاصة إلى أي مستودع عام وأدرجها في .gitignore.",
    });
  }

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.length > 5000) continue;
    for (const rule of STATIC_RULES) {
      if (rule.pattern.test(line)) {
        findings.push({
          id: `${filePath}-${rule.id}-${i + 1}`,
          ruleId: rule.id,
          title: rule.title,
          severity: rule.severity,
          filePath,
          lineNumber: i + 1,
          excerpt: maskSensitiveExcerpt(line),
          mitreTactic: rule.mitreTactic,
          recommendation: rule.recommendation,
        });
      }
    }

    const linkFindings = analyzeMessageLinks(line).filter(
      (l) => l.riskLevel !== "safe"
    );
    for (const link of linkFindings) {
      findings.push({
        id: `${filePath}-LINK-${i + 1}-${link.url.slice(0, 16)}`,
        ruleId: "SEC-SUSPICIOUS-LINK",
        title: "رابط مشبوه أو محتمل التصيد",
        severity: link.riskLevel === "high" ? "high" : "medium",
        filePath,
        lineNumber: i + 1,
        excerpt: `${link.url.slice(0, 90)} (${link.flags.join("، ")})`,
        mitreTactic: "Initial Access / Phishing (T1566)",
        recommendation:
          "تحقق من النطاق الحقيقي قبل الفتح أو الإدخال، ولا ترسل أي بيانات حساسة عبر روابط مختصرة أو غير مشفرة.",
      });
    }
  }

  return findings;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

const SKIP_DIRS = new Set(["node_modules", ".git", ".next", "dist", "build", ".gradle"]);

export async function processAttachedFiles(
  fileList: FileList | File[]
): Promise<ScannedFileItem[]> {
  const files = Array.from(fileList);
  const results: ScannedFileItem[] = [];

  for (const file of files) {
    if (results.length >= 120) break;

    const relativePath =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
      file.name;

    const segments = relativePath.split("/");
    if (segments.some((seg) => SKIP_DIRS.has(seg))) {
      continue;
    }

    const id = `${relativePath}-${file.size}-${Math.random().toString(36).slice(2, 7)}`;

    if (isTextFile(file) && file.size <= 512 * 1024) {
      const content = await file.text();
      const localFindings = scanTextContent(relativePath, content);
      results.push({
        id,
        name: file.name,
        relativePath,
        size: file.size,
        mimeType: file.type || "text/plain",
        kind: "text",
        content,
        localFindings,
      });
    } else if (MEDIA_MIMES.has(file.type) && file.size <= 5 * 1024 * 1024) {
      const base64Data = await readFileAsBase64(file);
      results.push({
        id,
        name: file.name,
        relativePath,
        size: file.size,
        mimeType: file.type,
        kind: "media",
        base64Data,
        localFindings: [],
      });
    } else {
      const localFindings: LocalFinding[] = [];
      const lower = file.name.toLowerCase();
      if (
        lower.endsWith(".exe") ||
        lower.endsWith(".dll") ||
        lower.endsWith(".bat") ||
        lower.endsWith(".scr")
      ) {
        localFindings.push({
          id: `${relativePath}-exec`,
          ruleId: "SEC-BINARY-EXEC",
          title: "ملف تنفيذي يتطلب حذراً عالياً",
          severity: "medium",
          filePath: relativePath,
          excerpt: `${file.name} (${file.size} bytes)`,
          mitreTactic: "Execution (TA0002)",
          recommendation:
            "لا تشغّل ملفات تنفيذية من مصادر غير موثوقة وافحص التوقيع الرقمي والـ Hash قبل الاستخدام.",
        });
      }
      results.push({
        id,
        name: file.name,
        relativePath,
        size: file.size,
        mimeType: file.type || "application/octet-stream",
        kind: "binary",
        localFindings,
      });
    }
  }

  return results;
}
