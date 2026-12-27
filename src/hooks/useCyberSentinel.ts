import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AgentAuditEvent,
  AgentDiagnosticResult,
  AgentId,
  AgentMemoryState,
  AgentRoomProfile,
  BayesianBelief,
  CasualAppTrack,
  CasualSandboxReply,
  ChatSkillMode,
  ChatSourceLink,
  DeepAuditReport,
  OfficerVoiceProfileId,
  ScannedFileItem,
  SentinelMessage,
  VaultAuthConfig,
  WorkspaceTab,
} from "../types/cyber";
import {
  CASUAL_TRACK_INFO,
  INITIAL_AGENT_ROSTER,
  OFFICER_VOICE_PROFILES,
  RANK_LABELS,
  generateSaltHex,
  getActiveAssistantIds,
  getNextRank,
  hashVaultPassword,
} from "../utils/agentVault";
import {
  analyzeMessageLinks,
  normalizeArabicText,
  processAttachedFiles,
} from "../utils/localScanner";

const STORAGE_CHAT_KEY = "cyber_sentinel_chat_v1";
const STORAGE_MEMORY_KEY = "cyber_sentinel_memory_v1";
const STORAGE_ROSTER_KEY = "cyber_sentinel_agent_roster_v1";
const STORAGE_AUDIT_LOG_KEY = "cyber_sentinel_agent_audit_log_v1";
const STORAGE_VAULT_AUTH_KEY = "cyber_sentinel_vault_auth_v1";
const STORAGE_CASUAL_REPLIES_KEY = "cyber_sentinel_casual_replies_v1";
const STORAGE_CHAT_SKILL_KEY = "cyber_sentinel_chat_skill_v1";
const STORAGE_VOICE_KEY = "cyber_sentinel_officer_voice_v1";

const INITIAL_MESSAGES: SentinelMessage[] = [
  {
    id: "welcome-1",
    role: "assistant",
    text: "أهلاً بك في مركز الشات والوكلاء الأذكياء. اختر المهارة المطلوبة من الشريط بالأعلى (أمن وحماية، بحث ومصادر حية، حل مشاكل تقنية، أو تفكير عميق ومربح) واكتب سؤالك أو أرفق ملفاتك مباشرة.",
    timestamp: Date.now(),
  },
];

const INITIAL_MEMORY: AgentMemoryState = {
  totalScans: 0,
  threatsBlocked: 0,
  episodicIncidents: [],
  learnedPatterns: [],
  bayesianBeliefs: [],
};

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().slice(0, 10);
  }
  return Math.random().toString(36).slice(2, 12);
}

function computeNextBeliefs(
  prevBeliefs: BayesianBelief[] | undefined,
  topic: string,
  domain: ChatSkillMode,
  isPositive: boolean
): BayesianBelief[] {
  const cleanTopic = topic.trim().slice(0, 80) || "مهمة عامة";
  const normTopic = normalizeArabicText(cleanTopic);
  const list = Array.isArray(prevBeliefs) ? [...prevBeliefs] : [];
  const idx = list.findIndex(
    (b) => b.domain === domain && normalizeArabicText(b.topic) === normTopic
  );
  const now = new Date().toLocaleString("ar-EG");

  if (idx >= 0) {
    const curr = list[idx];
    const nextConf = isPositive
      ? Math.min(0.98, Number((curr.confidence + (1 - curr.confidence) * 0.22).toFixed(2)))
      : Math.max(0.15, Number((curr.confidence * 0.78).toFixed(2)));
    list[idx] = {
      ...curr,
      confidence: nextConf,
      successCount: curr.successCount + (isPositive ? 1 : 0),
      failureCount: curr.failureCount + (isPositive ? 0 : 1),
      updatedAt: now,
    };
    const [updated] = list.splice(idx, 1);
    return [updated, ...list].slice(0, 20);
  }

  const created: BayesianBelief = {
    id: makeId(),
    topic: cleanTopic,
    domain,
    confidence: isPositive ? 0.68 : 0.38,
    successCount: isPositive ? 1 : 0,
    failureCount: isPositive ? 0 : 1,
    updatedAt: now,
  };
  return [created, ...list].slice(0, 20);
}

function serializeAttachmentsForApi(files: ScannedFileItem[]) {
  return files
    .filter((f) => f.kind === "text" || f.kind === "media")
    .slice(0, 60)
    .map((f) => ({
      name: f.name,
      relativePath: f.relativePath,
      mimeType: f.mimeType,
      size: f.size,
      kind: f.kind,
      content: f.content,
      base64Data: f.base64Data,
    }));
}

export function useCyberSentinel() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("chat");
  const [messages, setMessages] = useState<SentinelMessage[]>(() =>
    loadFromStorage(STORAGE_CHAT_KEY, INITIAL_MESSAGES)
  );
  const [memory, setMemory] = useState<AgentMemoryState>(() => {
    const saved = loadFromStorage(STORAGE_MEMORY_KEY, INITIAL_MEMORY);
    return {
      ...INITIAL_MEMORY,
      ...saved,
      bayesianBeliefs: Array.isArray(saved.bayesianBeliefs)
        ? saved.bayesianBeliefs
        : [],
    };
  });
  const [attachedFiles, setAttachedFiles] = useState<ScannedFileItem[]>([]);
  const [deepReport, setDeepReport] = useState<DeepAuditReport | null>(null);

  const [isSending, setIsSending] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [chatSkillMode, setChatSkillMode] = useState<ChatSkillMode>(() =>
    loadFromStorage<ChatSkillMode>(STORAGE_CHAT_SKILL_KEY, "security")
  );
  const [officerVoiceProfile, setOfficerVoiceProfileState] =
    useState<OfficerVoiceProfileId>(() =>
      loadFromStorage<OfficerVoiceProfileId>(STORAGE_VOICE_KEY, "yaya_warm")
    );
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(
    null
  );
  const [loadingSpeechId, setLoadingSpeechId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [agentRoster, setAgentRoster] = useState<AgentRoomProfile[]>(() =>
    loadFromStorage(STORAGE_ROSTER_KEY, INITIAL_AGENT_ROSTER)
  );
  const [agentAuditLog, setAgentAuditLog] = useState<AgentAuditEvent[]>(() =>
    loadFromStorage(STORAGE_AUDIT_LOG_KEY, [])
  );
  const [vaultAuth, setVaultAuth] = useState<VaultAuthConfig | null>(() =>
    loadFromStorage<VaultAuthConfig | null>(STORAGE_VAULT_AUTH_KEY, null)
  );
  const [isVaultUnlocked, setIsVaultUnlocked] = useState(false);
  const [checkingAgentIds, setCheckingAgentIds] = useState<
    Record<string, boolean>
  >({});
  const [isCheckingAllAgents, setIsCheckingAllAgents] = useState(false);
  const [casualReplies, setCasualReplies] = useState<CasualSandboxReply[]>(() =>
    loadFromStorage(STORAGE_CASUAL_REPLIES_KEY, [])
  );
  const [isRunningCasualTask, setIsRunningCasualTask] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    try {
      const sanitized = messages.slice(-30).map((m) => ({
        ...m,
        audioBase64: undefined,
      }));
      window.localStorage.setItem(STORAGE_CHAT_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_MEMORY_KEY, JSON.stringify(memory));
    } catch {
      // Ignore storage errors
    }
  }, [memory]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_CHAT_SKILL_KEY,
        JSON.stringify(chatSkillMode)
      );
    } catch {
      // Ignore storage errors
    }
  }, [chatSkillMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_VOICE_KEY,
        JSON.stringify(officerVoiceProfile)
      );
    } catch {
      // Ignore storage errors
    }
  }, [officerVoiceProfile]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_VOICE_KEY,
        JSON.stringify(officerVoiceProfile)
      );
    } catch {
      // Ignore storage errors
    }
  }, [officerVoiceProfile]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_ROSTER_KEY, JSON.stringify(agentRoster));
    } catch {
      // Ignore storage errors
    }
  }, [agentRoster]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_AUDIT_LOG_KEY,
        JSON.stringify(agentAuditLog)
      );
    } catch {
      // Ignore storage errors
    }
  }, [agentAuditLog]);

  useEffect(() => {
    try {
      if (vaultAuth) {
        window.localStorage.setItem(
          STORAGE_VAULT_AUTH_KEY,
          JSON.stringify(vaultAuth)
        );
      } else {
        window.localStorage.removeItem(STORAGE_VAULT_AUTH_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [vaultAuth]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_CASUAL_REPLIES_KEY,
        JSON.stringify(casualReplies.slice(0, 20))
      );
    } catch {
      // Ignore storage errors
    }
  }, [casualReplies]);

  const stopSpeech = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setSpeakingMessageId(null);
  }, []);

  const playBase64Audio = useCallback(
    (msgId: string, base64: string, mimeType = "audio/wav") => {
      stopSpeech();
      const audio = new Audio(`data:${mimeType};base64,${base64}`);
      audioRef.current = audio;
      setSpeakingMessageId(msgId);
      audio.onended = () => {
        setSpeakingMessageId(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setSpeakingMessageId(null);
        audioRef.current = null;
      };
      void audio.play().catch(() => {
        setSpeakingMessageId(null);
      });
    },
    [stopSpeech]
  );

  const setOfficerVoiceProfile = useCallback(
    (profile: OfficerVoiceProfileId) => {
      stopSpeech();
      setOfficerVoiceProfileState(profile);
      setMessages((prev) =>
        prev.map((m) =>
          m.audioBase64 ? { ...m, audioBase64: undefined, audioMimeType: undefined } : m
        )
      );
    },
    [stopSpeech]
  );

  const speakMessage = useCallback(
    async (msgId: string, text: string, cachedBase64?: string, cachedMime?: string) => {
      if (speakingMessageId === msgId) {
        stopSpeech();
        return;
      }
      if (cachedBase64) {
        playBase64Audio(msgId, cachedBase64, cachedMime || "audio/wav");
        return;
      }

      setLoadingSpeechId(msgId);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            voiceProfile: officerVoiceProfile,
          }),
        });
        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        };
        if (!res.ok || !data.audioBase64) {
          throw new Error(data.error || "تعذر توليد الصوت.");
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  audioBase64: data.audioBase64,
                  audioMimeType: data.mimeType || "audio/wav",
                }
              : m
          )
        );
        playBase64Audio(msgId, data.audioBase64, data.mimeType || "audio/wav");
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "تعذر تشغيل النطق الصوتي."
        );
      } finally {
        setLoadingSpeechId(null);
      }
    },
    [officerVoiceProfile, playBase64Audio, speakingMessageId, stopSpeech]
  );

  const testOfficerVoice = useCallback(async () => {
    const sample = OFFICER_VOICE_PROFILES[officerVoiceProfile].sampleLine;
    await speakMessage("officer-voice-test", sample);
  }, [officerVoiceProfile, speakMessage]);

  const attachFiles = useCallback(async (fileList: FileList | File[]) => {
    setErrorMsg(null);
    const processed = await processAttachedFiles(fileList);
    if (processed.length === 0) {
      setErrorMsg("لم يتم العثور على ملفات صالحة للفحص داخل الاختيار.");
      return;
    }
    setAttachedFiles((prev) => {
      const existingPaths = new Set(prev.map((f) => f.relativePath));
      const merged = [...prev];
      for (const item of processed) {
        if (!existingPaths.has(item.relativePath)) {
          merged.push(item);
        }
      }
      return merged.slice(0, 120);
    });
  }, []);

  const removeAttachedFile = useCallback((id: string) => {
    setAttachedFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const clearAttachments = useCallback(() => {
    setAttachedFiles([]);
    setDeepReport(null);
  }, []);

  const buildMemoryContextString = useCallback(() => {
    const recentIncidents = memory.episodicIncidents
      .slice(0, 3)
      .map(
        (inc) =>
          `- ${inc.targetSummary}: ${inc.verdict} (درجة الخطر ${inc.riskScore}/100)`
      )
      .join("\n");
    const patterns = memory.learnedPatterns.slice(0, 6).join("، ");
    const beliefs = (memory.bayesianBeliefs || [])
      .slice(0, 6)
      .map(
        (b) =>
          `- [${b.domain}] ${b.topic}: ثقة ${Math.round(b.confidence * 100)}% (${b.successCount} نجاح / ${b.failureCount} إخفاق)`
      )
      .join("\n");
    return `إجمالي الفحوصات: ${memory.totalScans} | التهديدات المرصودة: ${memory.threatsBlocked}\n${
      recentIncidents ? `أحدث الحوادث:\n${recentIncidents}\n` : ""
    }${patterns ? `الأنماط المتعلمة: ${patterns}\n` : ""}${
      beliefs ? `فرضيات التعلّم البايزية:\n${beliefs}` : ""
    }`;
  }, [memory]);

  const sendChatMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed && attachedFiles.length === 0) return;

      setErrorMsg(null);
      const attachedNames = attachedFiles.map((f) => f.relativePath);
      const detectedLinks = trimmed
        ? analyzeMessageLinks(trimmed).filter((l) => l.riskLevel !== "safe")
        : [];

      const userMsg: SentinelMessage = {
        id: makeId(),
        role: "user",
        text:
          trimmed ||
          `افحص المرفقات التالية أمنياً (${attachedNames.length} ملف): ${attachedNames
            .slice(0, 5)
            .join("، ")}`,
        timestamp: Date.now(),
        attachedNames: attachedNames.length > 0 ? attachedNames : undefined,
        linkAlerts: detectedLinks.length > 0 ? detectedLinks : undefined,
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsSending(true);

      try {
        const history = messages.slice(-8).map((m) => ({
          role: m.role,
          text: m.text,
        }));

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            history,
            attachments: serializeAttachmentsForApi(attachedFiles),
            memoryContext: buildMemoryContextString(),
            skillMode: chatSkillMode,
            activeAgents: getActiveAssistantIds(agentRoster),
            linkAlerts: detectedLinks.length > 0 ? detectedLinks : undefined,
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          sources?: ChatSourceLink[];
          thoughtSummary?: string;
          error?: string;
        };
        if (!res.ok || !data.reply) {
          throw new Error(data.error || "حدث خطأ أثناء التواصل مع الوكيل.");
        }

        const assistantId = makeId();
        const assistantMsg: SentinelMessage = {
          id: assistantId,
          role: "assistant",
          text: data.reply,
          timestamp: Date.now(),
          skillMode: chatSkillMode,
          sources:
            Array.isArray(data.sources) && data.sources.length > 0
              ? data.sources
              : undefined,
          thoughtSummary: data.thoughtSummary,
        };

        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "تعذر إرسال الرسالة للوكيل.";
        setErrorMsg(msg);
        setMessages((prev) => [
          ...prev,
          {
            id: makeId(),
            role: "assistant",
            text: msg,
            timestamp: Date.now(),
            isError: true,
          },
        ]);
      } finally {
        setIsSending(false);
      }
    },
    [
      agentRoster,
      attachedFiles,
      buildMemoryContextString,
      chatSkillMode,
      messages,
    ]
  );

  const rateChatReply = useCallback(
    (msgId: string, rating: "helpful" | "needs_work") => {
      const idx = messages.findIndex((m) => m.id === msgId);
      if (idx < 0) return;
      const targetMsg = messages[idx];
      if (targetMsg.role !== "assistant" || targetMsg.isError) return;

      const prevUserMsg = [...messages.slice(0, idx)]
        .reverse()
        .find((m) => m.role === "user");
      const domain: ChatSkillMode = targetMsg.skillMode || "security";
      const topic =
        prevUserMsg?.text.replace(/\s+/g, " ").trim().slice(0, 65) ||
        `استشارة ${domain}`;

      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, feedback: rating } : m))
      );

      setMemory((prev) => ({
        ...prev,
        bayesianBeliefs: computeNextBeliefs(
          prev.bayesianBeliefs,
          topic,
          domain,
          rating === "helpful"
        ),
      }));
    },
    [messages]
  );

  const runDeepAudit = useCallback(
    async (userNotes = "") => {
      if (attachedFiles.length === 0) {
        setErrorMsg("أرفق ملفاً أو مجلداً أولاً لبدء التدقيق الفائق.");
        return;
      }

      setErrorMsg(null);
      setIsAnalyzing(true);

      const allLocalFindings = attachedFiles.flatMap((f) => f.localFindings);
      const localSummary = allLocalFindings
        .slice(0, 40)
        .map(
          (f) =>
            `[${f.severity.toUpperCase()}] ${f.filePath}${
              f.lineNumber ? `:${f.lineNumber}` : ""
            } — ${f.title} (${f.mitreTactic})`
        )
        .join("\n");

      try {
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            attachments: serializeAttachmentsForApi(attachedFiles),
            localFindingsSummary: localSummary,
            userNotes,
            activeAgents: getActiveAssistantIds(agentRoster),
          }),
        });

        const data = (await res.json()) as {
          report?: DeepAuditReport;
          error?: string;
        };

        if (!res.ok || !data.report) {
          throw new Error(data.error || "تعذر إتمام التدقيق العميق.");
        }

        const report = data.report;
        setDeepReport(report);

        const tactics = Array.from(
          new Set(
            report.findings
              .map((f) => f.mitreTactic)
              .filter(Boolean)
              .slice(0, 4)
          )
        );
        const firstPath = attachedFiles[0]?.relativePath || "ملفات مرفقة";
        const targetSummary =
          attachedFiles.length === 1
            ? firstPath
            : `${attachedFiles.length} ملفات (${firstPath.split("/")[0]})`;

        setMemory((prev) => {
          let nextBeliefs = computeNextBeliefs(
            prev.bayesianBeliefs,
            `تدقيق ${targetSummary}`,
            "security",
            true
          );
          if (report.findings[0]?.title) {
            nextBeliefs = computeNextBeliefs(
              nextBeliefs,
              report.findings[0].title,
              "security",
              true
            );
          }
          return {
            totalScans: prev.totalScans + 1,
            threatsBlocked:
              prev.threatsBlocked +
              report.findings.length +
              allLocalFindings.length,
            episodicIncidents: [
              {
                id: makeId(),
                timestamp: new Date().toLocaleString("ar-EG"),
                targetSummary,
                verdict: report.overallVerdict,
                riskScore: report.riskScore,
                findingsCount: report.findings.length,
                topMitreTactics: tactics,
              },
              ...prev.episodicIncidents,
            ].slice(0, 20),
            learnedPatterns: Array.from(
              new Set([
                ...report.findings.map((f) => f.title),
                ...prev.learnedPatterns,
              ])
            ).slice(0, 15),
            bayesianBeliefs: nextBeliefs,
          };
        });

        if (autoSpeak && report.spokenSummary) {
          void speakMessage(`audit-${Date.now()}`, report.spokenSummary);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "فشل التدقيق الأمني العميق."
        );
      } finally {
        setIsAnalyzing(false);
      }
    },
    [agentRoster, attachedFiles, autoSpeak, speakMessage]
  );

  const startVoiceRecording = useCallback(async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg("المتصفح لا يدعم تسجيل الصوت من الميكروفون.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        if (blob.size < 200) return;
        setIsTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const s = typeof reader.result === "string" ? reader.result : "";
              const idx = s.indexOf(",");
              resolve(idx >= 0 ? s.slice(idx + 1) : s);
            };
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          });

          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ audioBase64: base64, mimeType }),
          });
          const data = (await res.json()) as {
            transcript?: string;
            error?: string;
          };
          if (!res.ok) {
            throw new Error(data.error || "تعذر تفريغ الصوت.");
          }
          if (data.transcript) {
            await sendChatMessage(data.transcript);
          }
        } catch (err) {
          setErrorMsg(
            err instanceof Error ? err.message : "تعذر تحويل الصوت إلى نص."
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      recorderRef.current = recorder;
      setIsRecording(true);
    } catch {
      setErrorMsg("تعذر الوصول إلى الميكروفون. تحقق من أذونات المتصفح.");
    }
  }, [sendChatMessage]);

  const stopVoiceRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  }, []);

  const clearChat = useCallback(() => {
    stopSpeech();
    setMessages(INITIAL_MESSAGES);
  }, [stopSpeech]);

  const clearMemory = useCallback(() => {
    setMemory(INITIAL_MEMORY);
  }, []);

  const appendAuditEvent = useCallback(
    (
      agentId: AgentId,
      agentName: string,
      action: AgentAuditEvent["action"],
      detail: string
    ) => {
      const entry: AgentAuditEvent = {
        id: makeId(),
        timestamp: new Date().toLocaleString("ar-EG"),
        agentId,
        agentName,
        action,
        detail,
      };
      setAgentAuditLog((prev) => [entry, ...prev].slice(0, 60));
    },
    []
  );

  const setupVaultPassword = useCallback(async (password: string) => {
    const clean = password.trim();
    const salt = generateSaltHex();
    const hash = await hashVaultPassword(clean, salt);
    setVaultAuth({
      salt,
      hash,
      updatedAt: new Date().toLocaleString("ar-EG"),
    });
    setIsVaultUnlocked(true);
  }, []);

  const unlockVault = useCallback(
    async (password: string): Promise<boolean> => {
      if (!vaultAuth) return false;
      const computed = await hashVaultPassword(password.trim(), vaultAuth.salt);
      if (computed === vaultAuth.hash) {
        setIsVaultUnlocked(true);
        return true;
      }
      return false;
    },
    [vaultAuth]
  );

  const changeVaultPassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!vaultAuth) {
        return { ok: false, error: "لا توجد كلمة مرور مفعّلة حالياً." };
      }
      const currentHash = await hashVaultPassword(
        currentPassword.trim(),
        vaultAuth.salt
      );
      if (currentHash !== vaultAuth.hash) {
        return { ok: false, error: "كلمة المرور الحالية غير صحيحة." };
      }
      const cleanNew = newPassword.trim();
      if (cleanNew.length < 4) {
        return {
          ok: false,
          error: "يجب أن تكون كلمة المرور الجديدة 4 أحرف على الأقل.",
        };
      }
      const nextSalt = generateSaltHex();
      const nextHash = await hashVaultPassword(cleanNew, nextSalt);
      setVaultAuth({
        salt: nextSalt,
        hash: nextHash,
        updatedAt: new Date().toLocaleString("ar-EG"),
      });
      return { ok: true };
    },
    [vaultAuth]
  );

  const lockVault = useCallback(() => {
    setIsVaultUnlocked(false);
  }, []);

  const runAgentSelfCheck = useCallback(
    async (agentId: AgentId) => {
      const target = agentRoster.find((a) => a.id === agentId);
      if (!target) return;

      setErrorMsg(null);
      setCheckingAgentIds((prev) => ({ ...prev, [agentId]: true }));

      try {
        const res = await fetch("/api/agent-self-check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ agentId }),
        });

        const data = (await res.json()) as {
          result?: AgentDiagnosticResult;
          error?: string;
        };

        if (!res.ok || !data.result) {
          throw new Error(data.error || "فشل اختبار الفحص الذاتي للوكيل.");
        }

        const result = data.result;
        setAgentRoster((prev) =>
          prev.map((a) =>
            a.id === agentId
              ? {
                  ...a,
                  status:
                    a.status === "exiled" ? "exiled" : result.statusVerdict,
                  lastCheck: result,
                }
              : a
          )
        );

        appendAuditEvent(
          agentId,
          target.name,
          "self_check",
          `دقة ${result.accuracyScore}% · زمن ${result.latencyMs}ms — ${result.summary}`
        );

        setMemory((prev) => ({
          ...prev,
          bayesianBeliefs: computeNextBeliefs(
            prev.bayesianBeliefs,
            `كفاءة الوكيل: ${target.name}`,
            "security",
            result.passed
          ),
        }));
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "تعذر تنفيذ الفحص الذاتي للوكيل.";
        setErrorMsg(msg);
        setAgentRoster((prev) =>
          prev.map((a) =>
            a.id === agentId && a.status !== "exiled"
              ? { ...a, status: "offline" }
              : a
          )
        );
        appendAuditEvent(
          agentId,
          target.name,
          "self_check",
          `تعطل أثناء الفحص الذاتي: ${msg}`
        );
      } finally {
        setCheckingAgentIds((prev) => ({ ...prev, [agentId]: false }));
      }
    },
    [agentRoster, appendAuditEvent]
  );

  const runAllAgentsSelfCheck = useCallback(async () => {
    const targets = agentRoster.filter((a) => a.status !== "exiled");
    if (targets.length === 0) return;
    setIsCheckingAllAgents(true);
    try {
      for (const agent of targets) {
        await runAgentSelfCheck(agent.id);
      }
    } finally {
      setIsCheckingAllAgents(false);
    }
  }, [agentRoster, runAgentSelfCheck]);

  const promoteAgent = useCallback(
    (agentId: AgentId) => {
      const target = agentRoster.find((a) => a.id === agentId);
      if (!target || target.status === "exiled") return;
      const next = getNextRank(target.rank);
      if (!next) return;

      setAgentRoster((prev) =>
        prev.map((a) => (a.id === agentId ? { ...a, rank: next } : a))
      );
      appendAuditEvent(
        agentId,
        target.name,
        "promote",
        `ترقية من "${RANK_LABELS[target.rank]}" إلى "${RANK_LABELS[next]}".`
      );
    },
    [agentRoster, appendAuditEvent]
  );

  const exileAgent = useCallback(
    (agentId: AgentId, track: CasualAppTrack, reason?: string) => {
      const target = agentRoster.find((a) => a.id === agentId);
      if (!target || target.isOfficer) return;

      setAgentRoster((prev) =>
        prev.map((a) =>
          a.id === agentId
            ? { ...a, status: "exiled", exiledTrack: track }
            : a
        )
      );

      const trackLabel = CASUAL_TRACK_INFO[track].label;
      appendAuditEvent(
        agentId,
        target.name,
        "exile",
        `نقل إلى "${trackLabel}"${reason ? ` — السبب: ${reason}` : " بسبب التقصير أو الكسل في المهام الأمنية."}`
      );
    },
    [agentRoster, appendAuditEvent]
  );

  const restoreAgent = useCallback(
    (agentId: AgentId) => {
      const target = agentRoster.find((a) => a.id === agentId);
      if (!target || target.status !== "exiled") return;

      setAgentRoster((prev) =>
        prev.map((a) =>
          a.id === agentId
            ? { ...a, status: "active", exiledTrack: undefined }
            : a
        )
      );

      appendAuditEvent(
        agentId,
        target.name,
        "restore",
        "إعادة الوكيل من التطبيقات العامة إلى صفوف الفريق الأمني."
      );
    },
    [agentRoster, appendAuditEvent]
  );

  const runCasualSandboxTask = useCallback(
    async (agentId: AgentId, prompt: string) => {
      const target = agentRoster.find(
        (a) => a.id === agentId && a.status === "exiled"
      );
      if (!target || !target.exiledTrack || !prompt.trim()) return;

      setErrorMsg(null);
      setIsRunningCasualTask(true);

      try {
        const res = await fetch("/api/casual-sandbox", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            agentName: target.name,
            track: target.exiledTrack,
            prompt: prompt.trim(),
          }),
        });

        const data = (await res.json()) as { reply?: string; error?: string };
        if (!res.ok || !data.reply) {
          throw new Error(
            data.error || "تعذر تنفيذ المهمة في قسم التطبيقات العامة."
          );
        }

        const entry: CasualSandboxReply = {
          id: makeId(),
          agentId: target.id,
          agentName: target.name,
          track: target.exiledTrack,
          prompt: prompt.trim(),
          reply: data.reply,
          timestamp: new Date().toLocaleString("ar-EG"),
        };
        setCasualReplies((prev) => [entry, ...prev].slice(0, 20));
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "تعذر تشغيل الوكيل في التطبيق العام."
        );
      } finally {
        setIsRunningCasualTask(false);
      }
    },
    [agentRoster]
  );

  const clearAgentAuditLog = useCallback(() => {
    setAgentAuditLog([]);
  }, []);

  return {
    activeTab,
    setActiveTab,
    messages,
    memory,
    attachedFiles,
    deepReport,
    isSending,
    isAnalyzing,
    isRecording,
    isTranscribing,
    autoSpeak,
    setAutoSpeak,
    chatSkillMode,
    setChatSkillMode,
    officerVoiceProfile,
    setOfficerVoiceProfile,
    testOfficerVoice,
    speakingMessageId,
    loadingSpeechId,
    errorMsg,
    setErrorMsg,
    attachFiles,
    removeAttachedFile,
    clearAttachments,
    sendChatMessage,
    rateChatReply,
    runDeepAudit,
    speakMessage,
    stopSpeech,
    startVoiceRecording,
    stopVoiceRecording,
    clearChat,
    clearMemory,
    hasVaultPassword: Boolean(vaultAuth),
    vaultUpdatedAt: vaultAuth?.updatedAt ?? null,
    isVaultUnlocked,
    setupVaultPassword,
    unlockVault,
    changeVaultPassword,
    lockVault,
    agentRoster,
    agentAuditLog,
    checkingAgentIds,
    isCheckingAllAgents,
    casualReplies,
    isRunningCasualTask,
    runAgentSelfCheck,
    runAllAgentsSelfCheck,
    promoteAgent,
    exileAgent,
    restoreAgent,
    runCasualSandboxTask,
    clearAgentAuditLog,
  };
}
