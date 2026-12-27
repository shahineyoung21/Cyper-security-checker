import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  FolderUp,
  Globe,
  Mic,
  Paperclip,
  Send,
  Shield,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TrendingUp,
  Volume2,
  Wrench,
  X,
} from "lucide-react";
import {
  type DragEvent,
  type FormEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import type {
  ChatSkillMode,
  ScannedFileItem,
  SentinelMessage,
} from "../types/cyber";

interface ChatWorkspaceProps {
  messages: SentinelMessage[];
  attachedFiles: ScannedFileItem[];
  isSending: boolean;
  isRecording: boolean;
  isTranscribing: boolean;
  chatSkillMode: ChatSkillMode;
  speakingMessageId: string | null;
  loadingSpeechId: string | null;
  onChangeSkillMode: (mode: ChatSkillMode) => void;
  onClearChat: () => void;
  onAttachFiles: (files: FileList | File[]) => Promise<void>;
  onRemoveFile: (id: string) => void;
  onSendMessage: (text: string) => Promise<void>;
  onRateReply: (msgId: string, rating: "helpful" | "needs_work") => void;
  onSpeakMessage: (
    msgId: string,
    text: string,
    cachedBase64?: string,
    cachedMime?: string
  ) => Promise<void>;
  onStartRecording: () => Promise<void>;
  onStopRecording: () => void;
  onOpenScanner: () => void;
}

const SKILL_MODES: Array<{
  id: ChatSkillMode;
  label: string;
  hint: string;
  starters: string[];
}> = [
  {
    id: "security",
    label: "أمن وحماية",
    hint: "كشف الثغرات، منع تسريب المفاتيح، وقواعد التحصين",
    starters: [
      "افحص الملفات المرفقة بحثاً عن ثغرات وتسريب مفاتيح API",
      "ما خطوات تحصين خادمي ومنع محاولات الاختراق وسحب البيانات؟",
      "أنشئ لي قواعد جدار حماية و CSP صارمة لتطبيق الويب",
    ],
  },
  {
    id: "research",
    label: "بحث ومصادر حية",
    hint: "بحث مباشر في الويب بالمصادر والروابط الموثقة",
    starters: [
      "ابحث لي عن أحدث وأفضل أدوات الذكاء الاصطناعي المفتوحة المصدر هذا العام",
      "قارن لي بين أفضل خوادم الاستضافة السحابية من حيث السعر والأداء الآن",
      "ما أحدث التطورات في حماية تطبيقات الويب و APIs؟",
    ],
  },
  {
    id: "tech",
    label: "حل مشاكل تقنية",
    hint: "تشخيص جذري للأعطال البرمجية، الأداء، وقواعد البيانات",
    starters: [
      "عندي بطء في استعلامات قاعدة البيانات وزيادة في استهلاك الذاكرة، كيف أحلها؟",
      "ساعدني في تصميم معمارية API سريعة وقابلة للتوسع بدون تعقيد",
      "راجع هذا المنطق البرمجي واقترح إصلاح الأخطاء وتحسين الأداء",
    ],
  },
  {
    id: "strategy",
    label: "تفكير عميق ومربح",
    hint: "خطط عملية، أفكار منتجات مربحة، وأتمتة ذكية عالية العائد",
    starters: [
      "اقترح 3 أفكار خدمات تقنية أو أتمتة ذكية مطلوبة في السوق ويمكن تحويلها لدخل مستمر",
      "كيف أحوّل هذا المشروع إلى منتج SaaS عملي ومربح بأقل تكلفة تشغيل؟",
      "ضع لي خطة تنفيذية من 4 مراحل لرفع العائد وتقليل الهدر التشغيلي",
    ],
  },
];

const MODE_LABELS: Record<ChatSkillMode, string> = {
  security: "أمن وحماية",
  research: "بحث ومصادر حية",
  tech: "حل مشاكل تقنية",
  strategy: "تفكير عميق ومربح",
};

const FOLDER_INPUT_ATTRS = {
  webkitdirectory: "",
  directory: "",
} as InputHTMLAttributes<HTMLInputElement>;

export function ChatWorkspace({
  messages,
  attachedFiles,
  isSending,
  isRecording,
  isTranscribing,
  chatSkillMode,
  speakingMessageId,
  loadingSpeechId,
  onChangeSkillMode,
  onClearChat,
  onAttachFiles,
  onRemoveFile,
  onSendMessage,
  onRateReply,
  onSpeakMessage,
  onStartRecording,
  onStopRecording,
  onOpenScanner,
}: ChatWorkspaceProps) {
  const [input, setInput] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isSending]);

  const activeSkill =
    SKILL_MODES.find((m) => m.id === chatSkillMode) ?? SKILL_MODES[0];

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (isSending) return;
    if (!input.trim() && attachedFiles.length === 0) return;
    const text = input;
    setInput("");
    await onSendMessage(text);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onAttachFiles(e.dataTransfer.files);
    }
  };

  const handleCopyReply = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(msgId);
      setTimeout(() => setCopiedId((curr) => (curr === msgId ? null : curr)), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const totalLocalAlerts = attachedFiles.reduce(
    (sum, f) => sum + f.localFindings.length,
    0
  );

  const renderSkillIcon = (id: ChatSkillMode) => {
    if (id === "research") return <Globe className="h-3.5 w-3.5" aria-hidden="true" />;
    if (id === "tech") return <Wrench className="h-3.5 w-3.5" aria-hidden="true" />;
    if (id === "strategy") return <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />;
    return <Shield className="h-3.5 w-3.5" aria-hidden="true" />;
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => void handleDrop(e)}
      className={`flex h-[calc(100vh-11rem)] md:h-[calc(100vh-8rem)] flex-col rounded-2xl border bg-[#11162a] transition-colors ${
        isDragging ? "border-[#19d6c0]" : "border-[#272f52]"
      }`}
    >
      {/* Workspace Toolbar & Multi-Skill Selector */}
      <div className="border-b border-[#272f52] px-4 py-3 sm:px-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-[#eef0f9]">
              مركز الشات والوكلاء الأذكياء
            </h1>
            <p className="text-xs text-[#8690b8]">{activeSkill.hint}</p>
          </div>

          <button
            type="button"
            onClick={onClearChat}
            aria-label="مسح المحادثة"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#272f52] bg-[#171d38] px-3 text-xs font-medium text-[#8690b8] transition-colors hover:text-[#eef0f9] whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>محادثة جديدة</span>
          </button>
        </div>

        <div
          role="group"
          aria-label="اختر مهارة الوكلاء في الدردشة"
          className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#272f52] bg-[#0a0e1a]/60 p-1"
        >
          {SKILL_MODES.map((mode) => {
            const active = chatSkillMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeSkillMode(mode.id)}
                className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[#19d6c0] text-[#0a0e1a]"
                    : "text-[#8690b8] hover:text-[#eef0f9]"
                }`}
              >
                {renderSkillIcon(mode.id)}
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const isCopied = copiedId === msg.id;

          return (
            <div
              key={msg.id}
              className={`flex ${isUser ? "justify-start" : "justify-end"}`}
            >
              <div
                className={`max-w-[92%] sm:max-w-[80%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed ${
                  msg.isError
                    ? "border border-[#ff5a7a]/40 bg-[#ff5a7a]/10 text-[#ff5a7a]"
                    : isUser
                      ? "border border-[#272f52] bg-[#171d38] text-[#eef0f9]"
                      : "border border-[#19d6c0]/30 bg-[#0d1528] text-[#eef0f9]"
                }`}
              >
                {!isUser && !msg.isError && msg.skillMode && (
                  <p className="mb-2 text-[11px] font-semibold text-[#19d6c0]">
                    {MODE_LABELS[msg.skillMode]}
                  </p>
                )}

                {msg.attachedNames && msg.attachedNames.length > 0 && (
                  <p className="mb-2 text-xs font-mono text-[#19d6c0] border-b border-[#272f52] pb-1.5">
                    مرفقات ({msg.attachedNames.length}):{" "}
                    {msg.attachedNames.slice(0, 4).join(" · ")}
                    {msg.attachedNames.length > 4
                      ? ` · +${msg.attachedNames.length - 4}`
                      : ""}
                  </p>
                )}

                <div className="whitespace-pre-wrap break-words">{msg.text}</div>

                {isUser && msg.linkAlerts && msg.linkAlerts.length > 0 && (
                  <div className="mt-2.5 border-t border-[#ffb648]/40 pt-2 space-y-1.5 text-xs">
                    <p className="inline-flex items-center gap-1.5 font-bold text-[#ffb648]">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>تنبيه فحص الروابط المسبق</span>
                    </p>
                    {msg.linkAlerts.map((alert) => (
                      <div
                        key={alert.url}
                        className="rounded-lg border border-[#272f52] bg-[#0a0e1a]/70 px-2.5 py-1.5 space-y-0.5"
                      >
                        <p
                          className={`font-mono text-[11px] truncate ${
                            alert.riskLevel === "high"
                              ? "text-[#ff5a7a]"
                              : "text-[#ffb648]"
                          }`}
                        >
                          {alert.url}
                        </p>
                        <p className="text-[11px] text-[#8690b8]">
                          {alert.flags.join(" · ")}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {!isUser && !msg.isError && msg.thoughtSummary && (
                  <details className="mt-3 border-t border-[#272f52]/70 pt-2 text-xs text-[#8690b8]">
                    <summary className="cursor-pointer font-medium text-[#19d6c0] hover:underline">
                      عرض خلاصة التفكير العميق
                    </summary>
                    <p className="mt-2 whitespace-pre-wrap rounded-xl border border-[#272f52] bg-[#0a0e1a]/70 p-3 text-xs leading-relaxed text-[#eef0f9]">
                      {msg.thoughtSummary}
                    </p>
                  </details>
                )}

                {!isUser && !msg.isError && msg.sources && msg.sources.length > 0 && (
                  <div className="mt-3 border-t border-[#272f52]/70 pt-2.5 space-y-1.5">
                    <p className="text-[11px] font-bold text-[#8690b8]">
                      المصادر والروابط الموثقة:
                    </p>
                    <div className="flex flex-col gap-1">
                      {msg.sources.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-[#19d6c0] hover:underline truncate"
                        >
                          <ExternalLink
                            className="h-3 w-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {src.title || src.url}
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {!isUser && !msg.isError && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#272f52]/60 pt-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onRateReply(msg.id, "helpful")}
                        aria-pressed={msg.feedback === "helpful"}
                        className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                          msg.feedback === "helpful"
                            ? "bg-[#19d6c0]/15 text-[#19d6c0]"
                            : "text-[#8690b8] hover:text-[#19d6c0]"
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>أفادني</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRateReply(msg.id, "needs_work")}
                        aria-pressed={msg.feedback === "needs_work"}
                        className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                          msg.feedback === "needs_work"
                            ? "bg-[#ffb648]/15 text-[#ffb648]"
                            : "text-[#8690b8] hover:text-[#ffb648]"
                        }`}
                      >
                        <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>يحتاج تحسين</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={loadingSpeechId === msg.id}
                        onClick={() =>
                          void onSpeakMessage(
                            msg.id,
                            msg.text,
                            msg.audioBase64,
                            msg.audioMimeType
                          )
                        }
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[#8690b8] transition-colors hover:text-[#19d6c0] disabled:opacity-50"
                      >
                        {speakingMessageId === msg.id ? (
                          <>
                            <Square className="h-3 w-3 text-[#19d6c0]" aria-hidden="true" />
                            <span className="text-[#19d6c0]">إيقاف</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {loadingSpeechId === msg.id ? "جاري النطق..." : "نطق"}
                            </span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopyReply(msg.id, msg.text)}
                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[#8690b8] transition-colors hover:text-[#19d6c0]"
                      >
                        {isCopied ? (
                          <>
                            <Check
                              className="h-3.5 w-3.5 text-[#19d6c0]"
                              aria-hidden="true"
                            />
                            <span className="text-[#19d6c0]">تم النسخ</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>نسخ الرد</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isSending && (
          <div className="flex justify-end">
            <div className="rounded-2xl border border-[#272f52] bg-[#0d1528] px-4 py-3 text-xs text-[#8690b8]">
              الفريق الذكي ({activeSkill.label}) يبحث ويفكر بعمق لصياغة الرد...
            </div>
          </div>
        )}

        {messages.length <= 1 && (
          <div className="pt-2 space-y-2">
            <p className="text-xs font-medium text-[#8690b8]">
              أمثلة سريعة لوضع &ldquo;{activeSkill.label}&rdquo;:
            </p>
            <div className="flex flex-wrap gap-2">
              {activeSkill.starters.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void onSendMessage(prompt)}
                  className="min-h-[40px] rounded-xl border border-[#272f52] bg-[#171d38] px-3.5 py-2 text-xs font-medium text-[#eef0f9] transition-colors hover:border-[#19d6c0] text-right"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Attached Files Strip */}
      {attachedFiles.length > 0 && (
        <div className="border-t border-[#272f52] bg-[#0a0e1a]/70 px-4 py-2.5 sm:px-6 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#eef0f9] tabular-nums">
              مرفقات جاهزة للتحليل: {attachedFiles.length} ملف
              {totalLocalAlerts > 0 && (
                <span className="text-[#ff5a7a] font-bold">
                  {" "}
                  · {totalLocalAlerts} مؤشر خطر مكتشف محلياً
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={onOpenScanner}
              className="text-xs font-semibold text-[#19d6c0] hover:underline"
            >
              فتح لوحة التدقيق المفصل
            </button>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {attachedFiles.slice(0, 12).map((file) => (
              <div
                key={file.id}
                className="flex shrink-0 items-center gap-2 rounded-lg border border-[#272f52] bg-[#171d38] px-2.5 py-1 text-xs text-[#eef0f9]"
              >
                <span className="max-w-[160px] truncate font-mono">
                  {file.relativePath}
                </span>
                {file.localFindings.length > 0 && (
                  <span className="font-mono text-[11px] font-bold text-[#ff5a7a] tabular-nums">
                    ({file.localFindings.length})
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveFile(file.id)}
                  aria-label={`إزالة ${file.name}`}
                  className="text-[#8690b8] hover:text-[#ff5a7a]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
            {attachedFiles.length > 12 && (
              <span className="text-xs text-[#8690b8] whitespace-nowrap">
                +{attachedFiles.length - 12} ملف إضافي
              </span>
            )}
          </div>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="border-t border-[#272f52] bg-[#11162a] p-3 sm:p-4"
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void onAttachFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          {...FOLDER_INPUT_ATTRS}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void onAttachFiles(e.target.files);
            e.target.value = "";
          }}
        />

        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="إرفاق ملفات"
            aria-label="إرفاق ملفات"
            className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#272f52] bg-[#171d38] text-[#eef0f9] transition-colors hover:border-[#19d6c0]"
          >
            <Paperclip className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            title="إرفاق مجلد كامل"
            aria-label="إرفاق مجلد كامل"
            className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#272f52] bg-[#171d38] text-[#eef0f9] transition-colors hover:border-[#19d6c0]"
          >
            <FolderUp className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() =>
              isRecording ? onStopRecording() : void onStartRecording()
            }
            disabled={isTranscribing}
            title={isRecording ? "إيقاف الإملاء" : "إملاء الرسالة بالصوت"}
            aria-label={isRecording ? "إيقاف الإملاء" : "إملاء الرسالة بالصوت"}
            className={`flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border transition-colors ${
              isRecording
                ? "border-[#ff5a7a] bg-[#ff5a7a]/20 text-[#ff5a7a]"
                : "border-[#272f52] bg-[#171d38] text-[#eef0f9] hover:border-[#19d6c0]"
            }`}
          >
            {isRecording ? (
              <Square className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Mic className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isRecording
                ? "جاري تسجيل رسالتك النصية..."
                : isTranscribing
                  ? "جاري تحويل الصوت إلى نص..."
                  : `اكتب رسالتك في وضع "${activeSkill.label}" أو أسقط ملفاتك هنا...`
            }
            className="flex-1 min-h-[44px] max-h-32 resize-none rounded-xl border border-[#272f52] bg-[#171d38] px-3.5 py-2.5 text-sm text-[#eef0f9] placeholder:text-[#8690b8] focus:border-[#19d6c0] focus:outline-none"
          />

          <button
            type="submit"
            disabled={
              isSending || (!input.trim() && attachedFiles.length === 0)
            }
            aria-label="إرسال"
            className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl bg-[#19d6c0] text-[#0a0e1a] transition-colors hover:bg-[#14b8a6] disabled:opacity-40"
          >
            <Send className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
}
