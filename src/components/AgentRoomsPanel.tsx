import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  UserCheck,
  UserX,
  Volume2,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import type {
  AgentAuditEvent,
  AgentId,
  AgentRoomProfile,
  AgentStatus,
  CasualAppTrack,
  CasualSandboxReply,
  OfficerVoiceProfileId,
} from "../types/cyber";
import {
  CASUAL_TRACK_INFO,
  OFFICER_VOICE_PROFILES,
  RANK_LABELS,
  STATUS_LABELS,
  getNextRank,
} from "../utils/agentVault";

interface AgentRoomsPanelProps {
  hasVaultPassword: boolean;
  vaultUpdatedAt: string | null;
  isVaultUnlocked: boolean;
  onSetupPassword: (password: string) => Promise<void>;
  onUnlockVault: (password: string) => Promise<boolean>;
  onChangePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onLockVault: () => void;
  agentRoster: AgentRoomProfile[];
  agentAuditLog: AgentAuditEvent[];
  checkingAgentIds: Record<string, boolean>;
  isCheckingAllAgents: boolean;
  casualReplies: CasualSandboxReply[];
  isRunningCasualTask: boolean;
  onRunSelfCheck: (agentId: AgentId) => Promise<void>;
  onRunAllSelfChecks: () => Promise<void>;
  onPromoteAgent: (agentId: AgentId) => void;
  onExileAgent: (agentId: AgentId, track: CasualAppTrack, reason?: string) => void;
  onRestoreAgent: (agentId: AgentId) => void;
  onRunCasualTask: (agentId: AgentId, prompt: string) => Promise<void>;
  onClearAuditLog: () => void;
  officerVoiceProfile: OfficerVoiceProfileId;
  onChangeOfficerVoice: (profile: OfficerVoiceProfileId) => void;
  onTestOfficerVoice: () => Promise<void>;
  isTestingOfficerVoice: boolean;
  isPlayingOfficerVoice: boolean;
  onStopVoice: () => void;
}

const STATUS_TEXT_COLOR: Record<AgentStatus, string> = {
  active: "text-[#19d6c0]",
  lazy: "text-[#ffb648]",
  offline: "text-[#ff5a7a]",
  exiled: "text-[#ff5a7a]",
};

const ACTION_LABELS: Record<AgentAuditEvent["action"], string> = {
  self_check: "فحص ذاتي",
  promote: "ترقية رتبة",
  exile: "نقل للتطبيقات العامة",
  restore: "إعادة للفريق الأمني",
};

export function AgentRoomsPanel({
  hasVaultPassword,
  vaultUpdatedAt,
  isVaultUnlocked,
  onSetupPassword,
  onUnlockVault,
  onChangePassword,
  onLockVault,
  agentRoster,
  agentAuditLog,
  checkingAgentIds,
  isCheckingAllAgents,
  casualReplies,
  isRunningCasualTask,
  onRunSelfCheck,
  onRunAllSelfChecks,
  onPromoteAgent,
  onExileAgent,
  onRestoreAgent,
  onRunCasualTask,
  onClearAuditLog,
  officerVoiceProfile,
  onChangeOfficerVoice,
  onTestOfficerVoice,
  isTestingOfficerVoice,
  isPlayingOfficerVoice,
  onStopVoice,
}: AgentRoomsPanelProps) {
  // Password Gate State
  const [passwordInput, setPasswordInput] = useState("");
  const [confirmInput, setConfirmInput] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);

  // Change Password Drawer State
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [currPassInput, setCurrPassInput] = useState("");
  const [newPassInput, setNewPassInput] = useState("");
  const [changePassFeedback, setChangePassFeedback] = useState<string | null>(
    null
  );

  // Track Selection for Exiling
  const [selectedTracks, setSelectedTracks] = useState<
    Record<string, CasualAppTrack>
  >({
    codeAuditor: "casual_chat",
    leakHunter: "cooking",
    threatAnalyst: "hairstyling",
  });

  // Casual Sandbox Interaction State
  const exiledAgents = agentRoster.filter((a) => a.status === "exiled");
  const [sandboxAgentId, setSandboxAgentId] = useState<AgentId | "">("");
  const [sandboxPrompt, setSandboxPrompt] = useState("");

  const activeSandboxAgent =
    exiledAgents.find((a) => a.id === sandboxAgentId) ?? exiledAgents[0] ?? null;

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const clean = passwordInput.trim();
    if (clean.length < 4) {
      setAuthError("كلمة المرور يجب أن تكون 4 أحرف أو أرقام على الأقل.");
      return;
    }
    if (clean !== confirmInput.trim()) {
      setAuthError("كلمتا المرور غير متطابقتين.");
      return;
    }
    setIsSubmittingAuth(true);
    try {
      await onSetupPassword(clean);
      setPasswordInput("");
      setConfirmInput("");
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passwordInput.trim()) {
      setAuthError("أدخل كلمة المرور لفتح غرف الوكلاء.");
      return;
    }
    setIsSubmittingAuth(true);
    try {
      const ok = await onUnlockVault(passwordInput);
      if (!ok) {
        setAuthError("كلمة المرور غير صحيحة. حاول مرة أخرى.");
        return;
      }
      setPasswordInput("");
    } finally {
      setIsSubmittingAuth(false);
    }
  };

  const handleChangePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setChangePassFeedback(null);
    const res = await onChangePassword(currPassInput, newPassInput);
    if (!res.ok) {
      setChangePassFeedback(res.error || "تعذر تغيير كلمة المرور.");
      return;
    }
    setCurrPassInput("");
    setNewPassInput("");
    setChangePassFeedback("تم تحديث كلمة المرور السرية بنجاح.");
  };

  if (!isVaultUnlocked) {
    return (
      <div className="mx-auto max-w-lg py-6">
        <section className="rounded-2xl border border-[#272f52] bg-[#11162a] p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#19d6c0]/40 bg-[#19d6c0]/10 text-[#19d6c0]">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h1 className="text-xl font-bold text-[#eef0f9]">
                {hasVaultPassword
                  ? "قسم تقييم وغرف الوكلاء السري"
                  : "إعداد كلمة مرور قسم الوكلاء"}
              </h1>
              <p className="text-xs leading-relaxed text-[#8690b8]">
                {hasVaultPassword
                  ? "هذا القسم خاص بقائد الفريق فقط لفحص كفاءة الوكلاء، الترقية، ونقل الوكلاء الكسالى للتطبيقات العامة."
                  : "أنشئ كلمة مرور خاصة بك الآن لحماية لوحة تقييم الوكلاء. تُحفظ بصمتها مشفرة على جهازك فقط ولا يطلع عليها أحد غيرك."}
              </p>
            </div>
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded-xl border border-[#ff5a7a]/40 bg-[#ff5a7a]/10 px-4 py-3 text-xs font-medium text-[#ff5a7a]"
            >
              {authError}
            </div>
          )}

          {!hasVaultPassword ? (
            <form onSubmit={(e) => void handleSetupSubmit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="vault-setup-pass"
                  className="block text-xs font-medium text-[#eef0f9]"
                >
                  كلمة المرور الجديدة
                </label>
                <div className="relative">
                  <input
                    id="vault-setup-pass"
                    type={showPass ? "text" : "password"}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="أدخل 4 أحرف على الأقل..."
                    autoComplete="new-password"
                    className="w-full min-h-[44px] rounded-xl border border-[#272f52] bg-[#171d38] pl-11 pr-3.5 py-2.5 text-sm text-[#eef0f9] placeholder:text-[#8690b8] focus:border-[#19d6c0] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                    className="absolute left-2 top-1/2 -translate-y-1/2 p-2 text-[#8690b8] hover:text-[#eef0f9]"
                  >
                    {showPass ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="vault-setup-confirm"
                  className="block text-xs font-medium text-[#eef0f9]"
                >
                  تأكيد كلمة المرور
                </label>
                <input
                  id="vault-setup-confirm"
                  type={showPass ? "text" : "password"}
                  value={confirmInput}
                  onChange={(e) => setConfirmInput(e.target.value)}
                  placeholder="أعد كتابة كلمة المرور..."
                  autoComplete="new-password"
                  className="w-full min-h-[44px] rounded-xl border border-[#272f52] bg-[#171d38] px-3.5 py-2.5 text-sm text-[#eef0f9] placeholder:text-[#8690b8] focus:border-[#19d6c0] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmittingAuth}
                className="w-full min-h-[44px] rounded-xl bg-[#19d6c0] px-4 py-2.5 text-sm font-bold text-[#0a0e1a] transition-colors hover:bg-[#14b8a6] disabled:opacity-50 whitespace-nowrap"
              >
                {isSubmittingAuth ? "جاري التشفير والحفظ..." : "حفظ كلمة المرور والدخول"}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleUnlockSubmit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="vault-unlock-pass"
                  className="block text-xs font-medium text-[#eef0f9]"
                >
                  كلمة مرور المشرف
                </label>
                <div className="relative">
                  <input
                    id="vault-unlock-pass"
                    type={showPass ? "text" : "password"}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="أدخل كلمة المرور السرية..."
                    autoComplete="current-password"
                    className="w-full min-h-[44px] rounded-xl border border-[#272f52] bg-[#171d38] pl-11 pr-3.5 py-2.5 text-sm text-[#eef0f9] placeholder:text-[#8690b8] focus:border-[#19d6c0] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                    className="absolute left-2 top-1/2 -translate-y-1/2 p-2 text-[#8690b8] hover:text-[#eef0f9]"
                  >
                    {showPass ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmittingAuth}
                className="w-full min-h-[44px] rounded-xl bg-[#19d6c0] px-4 py-2.5 text-sm font-bold text-[#0a0e1a] transition-colors hover:bg-[#14b8a6] disabled:opacity-50 whitespace-nowrap"
              >
                {isSubmittingAuth ? "جاري التحقق..." : "فتح غرف الوكلاء"}
              </button>
            </form>
          )}
        </section>
      </div>
    );
  }

  const activeSecurityCount = agentRoster.filter(
    (a) => a.status === "active"
  ).length;
  const lazyOrOfflineCount = agentRoster.filter(
    (a) => a.status === "lazy" || a.status === "offline"
  ).length;
  const assistants = agentRoster.filter((a) => !a.isOfficer);
  const activeAssistantsCount = assistants.filter(
    (a) => a.status !== "exiled"
  ).length;

  return (
    <div className="space-y-6">
      {/* Command Header */}
      <section className="rounded-2xl border border-[#272f52] bg-[#11162a] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-bold text-[#eef0f9]">
              غرف الوكلاء وتقييم الأداء الذاتي
            </h1>
            <p className="text-sm text-[#8690b8]">
              تكوين الفريق الحالي: ضابط رئيسي (1) · وكلاء مساعدون في الأمن (
              <span className="font-mono tabular-nums text-[#eef0f9]">
                {activeAssistantsCount} من {assistants.length}
              </span>
              ){" "}
              {vaultUpdatedAt && (
                <>
                  · آخر تحديث لكلمة المرور:{" "}
                  <span className="tabular-nums">{vaultUpdatedAt}</span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isCheckingAllAgents}
              onClick={() => void onRunAllSelfChecks()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#19d6c0] px-4 py-2 text-xs sm:text-sm font-bold text-[#0a0e1a] transition-colors hover:bg-[#14b8a6] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Activity className="h-4 w-4" aria-hidden="true" />
              <span>
                {isCheckingAllAgents
                  ? "جاري فحص الغرف..."
                  : "فحص ذاتي شامل للجميع"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowChangePassword((v) => !v);
                setChangePassFeedback(null);
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#272f52] bg-[#171d38] px-3.5 py-2 text-xs font-semibold text-[#eef0f9] transition-colors hover:border-[#19d6c0] whitespace-nowrap shrink-0"
            >
              <KeyRound className="h-4 w-4 text-[#19d6c0]" aria-hidden="true" />
              <span>تغيير كلمة المرور</span>
            </button>

            <button
              type="button"
              onClick={onLockVault}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#272f52] bg-[#171d38] px-3.5 py-2 text-xs font-semibold text-[#ff5a7a] transition-colors hover:border-[#ff5a7a]/60 whitespace-nowrap shrink-0"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>قفل القسم</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 gap-4 border-t border-[#272f52] pt-4 sm:grid-cols-3">
          <div className="space-y-1">
            <p className="text-xs text-[#8690b8]">وكلاء نشطون في الخدمة</p>
            <p className="font-mono text-2xl font-bold text-[#19d6c0] tabular-nums">
              {activeSecurityCount} / {agentRoster.length}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-[#8690b8]">تحت المراجعة / بطيء أو متعطل</p>
            <p className="font-mono text-2xl font-bold text-[#ffb648] tabular-nums">
              {lazyOrOfflineCount}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-[#8690b8]">منقولون للتطبيقات العامة التافهة</p>
            <p className="font-mono text-2xl font-bold text-[#ff5a7a] tabular-nums">
              {exiledAgents.length}
            </p>
          </div>
        </div>

        {/* Change Password Form */}
        {showChangePassword && (
          <form
            onSubmit={(e) => void handleChangePasswordSubmit(e)}
            className="border-t border-[#272f52] pt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 items-end"
          >
            <div className="space-y-1">
              <label
                htmlFor="curr-pass-field"
                className="block text-xs text-[#8690b8]"
              >
                كلمة المرور الحالية
              </label>
              <input
                id="curr-pass-field"
                type="password"
                value={currPassInput}
                onChange={(e) => setCurrPassInput(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-[#272f52] bg-[#171d38] px-3 py-2 text-xs text-[#eef0f9] focus:border-[#19d6c0] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="new-pass-field"
                className="block text-xs text-[#8690b8]"
              >
                كلمة المرور الجديدة
              </label>
              <input
                id="new-pass-field"
                type="password"
                value={newPassInput}
                onChange={(e) => setNewPassInput(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-[#272f52] bg-[#171d38] px-3 py-2 text-xs text-[#eef0f9] focus:border-[#19d6c0] focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-[#19d6c0] px-4 py-2 text-xs font-bold text-[#0a0e1a] hover:bg-[#14b8a6] whitespace-nowrap"
              >
                تحديث كلمة المرور
              </button>
              {changePassFeedback && (
                <span className="text-xs text-[#19d6c0]">
                  {changePassFeedback}
                </span>
              )}
            </div>
          </form>
        )}
      </section>

      {/* Agent Rooms Grid */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#eef0f9]">
          غرف القيادة والوكلاء المساعدين (الضابط + 3 وكلاء)
        </h2>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {agentRoster.map((agent) => {
            const isChecking = Boolean(checkingAgentIds[agent.id]);
            const isExiled = agent.status === "exiled";
            const nextRank = getNextRank(agent.rank);
            const selectedTrack =
              selectedTracks[agent.id] || "casual_chat";

            return (
              <article
                key={agent.id}
                className="rounded-2xl border border-[#272f52] bg-[#11162a] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Quiet Metadata + Title */}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8690b8]">
                      <span>
                        {agent.roomLabel} · {agent.englishRole}
                      </span>
                      <span
                        className={`font-bold ${STATUS_TEXT_COLOR[agent.status]}`}
                      >
                        {STATUS_LABELS[agent.status]}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-lg font-bold text-[#eef0f9]">
                        {agent.name}
                      </h3>
                      <span className="text-xs font-medium text-[#19d6c0]">
                        الرتبة: {RANK_LABELS[agent.rank]}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-[#8690b8]">
                      {agent.specialty}
                    </p>
                  </div>

                  {/* Self-Check Telemetry */}
                  <div className="border-t border-[#272f52] pt-3 space-y-2">
                    {agent.lastCheck ? (
                      <>
                        <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-[#eef0f9]">
                          <span className="inline-flex items-center gap-1.5">
                            {agent.lastCheck.passed ? (
                              <CheckCircle2
                                className="h-3.5 w-3.5 text-[#19d6c0]"
                                aria-hidden="true"
                              />
                            ) : (
                              <ShieldAlert
                                className="h-3.5 w-3.5 text-[#ffb648]"
                                aria-hidden="true"
                              />
                            )}
                            <span>الدقة: {agent.lastCheck.accuracyScore}/100</span>
                          </span>
                          <span aria-hidden="true" className="text-[#8690b8]">
                            ·
                          </span>
                          <span>السرعة: {agent.lastCheck.latencyMs}ms</span>
                          <span aria-hidden="true" className="text-[#8690b8]">
                            ·
                          </span>
                          <span className="text-[#8690b8] font-sans">
                            {agent.lastCheck.checkedAt}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-[#eef0f9]">
                          {agent.lastCheck.summary}
                        </p>
                        <details className="text-xs text-[#8690b8]">
                          <summary className="cursor-pointer font-medium text-[#19d6c0] hover:underline">
                            عرض عينة إجابة الاختبار الحي
                          </summary>
                          <p className="mt-2 whitespace-pre-wrap rounded-xl border border-[#272f52] bg-[#0a0e1a]/70 p-3 text-xs leading-relaxed text-[#eef0f9]">
                            {agent.lastCheck.agentSampleResponse}
                          </p>
                        </details>
                      </>
                    ) : (
                      <p className="text-xs text-[#8690b8]">
                        لم يُجرَ فحص ذاتي حي لهذه الغرفة بعد. اضغط &ldquo;فحص ذاتي
                        الآن&rdquo; لقياس السرعة والدقة عبر الذكاء الاصطناعي.
                      </p>
                    )}
                  </div>
                </div>

                {/* Room Controls */}
                <div className="border-t border-[#272f52] pt-3 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isChecking || isExiled}
                      onClick={() => void onRunSelfCheck(agent.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#19d6c0] px-3.5 py-2 text-xs font-bold text-[#0a0e1a] transition-colors hover:bg-[#14b8a6] disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isChecking ? "جاري الفحص الحي..." : "فحص ذاتي الآن"}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={!nextRank || isExiled}
                      onClick={() => onPromoteAgent(agent.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#272f52] bg-[#171d38] px-3.5 py-2 text-xs font-semibold text-[#eef0f9] transition-colors hover:border-[#19d6c0] disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <ArrowUpRight
                        className="h-3.5 w-3.5 text-[#19d6c0]"
                        aria-hidden="true"
                      />
                      <span>
                        {nextRank
                          ? `ترقية إلى ${RANK_LABELS[nextRank]}`
                          : "أعلى رتبة"}
                      </span>
                    </button>
                  </div>

                  {agent.isOfficer && (
                    <div className="border-t border-[#272f52] pt-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="officer-voice-select"
                          className="text-xs font-semibold text-[#eef0f9]"
                        >
                          نبرة صوت الوكيل الزعيم (اختياري عند النطق)
                        </label>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          id="officer-voice-select"
                          value={officerVoiceProfile}
                          onChange={(e) =>
                            onChangeOfficerVoice(
                              e.target.value as OfficerVoiceProfileId
                            )
                          }
                          className="min-h-[40px] flex-1 rounded-xl border border-[#272f52] bg-[#171d38] px-3 py-2 text-xs text-[#eef0f9] focus:border-[#19d6c0] focus:outline-none"
                        >
                          {(
                            Object.keys(
                              OFFICER_VOICE_PROFILES
                            ) as OfficerVoiceProfileId[]
                          ).map((id) => (
                            <option key={id} value={id}>
                              {OFFICER_VOICE_PROFILES[id].label}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={isTestingOfficerVoice}
                          onClick={() =>
                            isPlayingOfficerVoice
                              ? onStopVoice()
                              : void onTestOfficerVoice()
                          }
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#19d6c0]/50 bg-[#19d6c0]/10 px-3.5 py-2 text-xs font-bold text-[#19d6c0] transition-colors hover:bg-[#19d6c0]/20 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {isPlayingOfficerVoice ? (
                            <>
                              <Square className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>إيقاف الاختبار</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {isTestingOfficerVoice
                                  ? "جاري التجهيز..."
                                  : "اختبار النبرة الآن"}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-[11px] leading-relaxed text-[#8690b8]">
                        {OFFICER_VOICE_PROFILES[officerVoiceProfile].description}
                      </p>
                    </div>
                  )}

                  {!agent.isOfficer && (
                    <div className="flex flex-wrap items-center gap-2">
                      {!isExiled ? (
                        <>
                          <select
                            aria-label={`اختر التطبيق العام لنقل ${agent.name}`}
                            value={selectedTrack}
                            onChange={(e) =>
                              setSelectedTracks((prev) => ({
                                ...prev,
                                [agent.id]: e.target.value as CasualAppTrack,
                              }))
                            }
                            className="min-h-[40px] flex-1 rounded-xl border border-[#272f52] bg-[#171d38] px-3 py-2 text-xs text-[#eef0f9] focus:border-[#19d6c0] focus:outline-none"
                          >
                            <option value="casual_chat">
                              شات ترفيهي عام (غير حساس)
                            </option>
                            <option value="cooking">
                              تطبيق وصفات الطبيخ اليومية
                            </option>
                            <option value="hairstyling">
                              تطبيق قصات شعر حريمي وتصفيف
                            </option>
                          </select>

                          <button
                            type="button"
                            onClick={() =>
                              onExileAgent(
                                agent.id,
                                selectedTrack,
                                agent.lastCheck && !agent.lastCheck.passed
                                  ? "بطء أو تدني دقة الفحص الذاتي"
                                  : "إبعاد إداري من مهام الأمن الحساسة"
                              )
                            }
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#ff5a7a]/40 bg-[#ff5a7a]/10 px-3.5 py-2 text-xs font-bold text-[#ff5a7a] transition-colors hover:bg-[#ff5a7a]/20 whitespace-nowrap shrink-0"
                          >
                            <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>نقل للتطبيقات العامة</span>
                          </button>
                        </>
                      ) : (
                        <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ff5a7a]/30 bg-[#0a0e1a]/60 px-3 py-2.5">
                          <span className="text-xs text-[#ff5a7a]">
                            معزول حالياً في:{" "}
                            <strong>
                              {agent.exiledTrack
                                ? CASUAL_TRACK_INFO[agent.exiledTrack].label
                                : "التطبيقات العامة"}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => onRestoreAgent(agent.id)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#19d6c0]/50 bg-[#19d6c0]/10 px-3 py-1.5 text-xs font-bold text-[#19d6c0] hover:bg-[#19d6c0]/20 whitespace-nowrap shrink-0"
                          >
                            <RotateCcw
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>إعادة للفريق الأمني</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Casual / Non-Sensitive Apps Wing */}
      <section className="rounded-2xl border border-[#272f52] bg-[#11162a] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[#eef0f9]">
              جناح التطبيقات العامة التافهة (بيئة معزولة غير حساسة)
            </h2>
            <p className="text-xs text-[#8690b8]">
              أي وكيل كسول يتم نقله من فريق الأمن يُحرم من صلاحيات الفحص والملفات
              الحساسة، ويُوجّه هنا للدردشة العادية، وصفات الطبيخ، وقصات الشعر
              الحريمي فقط.
            </p>
          </div>
          <span className="font-mono text-xs text-[#8690b8] tabular-nums">
            الوكلاء المنقولون: {exiledAgents.length}
          </span>
        </div>

        {exiledAgents.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-[#272f52] bg-[#171d38]/40 p-4 text-xs text-[#8690b8]">
            <ShieldCheck
              className="h-5 w-5 shrink-0 text-[#19d6c0]"
              aria-hidden="true"
            />
            <span>
              جميع الوكلاء المساعدين يعملون حالياً ضمن الفريق الأمني. إذا تباطأ
              أحدهم أو قصّر في الفحص الذاتي، انقله من غرفته إلى هنا.
            </span>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {exiledAgents.map((agent) => {
                const track = agent.exiledTrack || "casual_chat";
                const info = CASUAL_TRACK_INFO[track];
                const isSelected = activeSandboxAgent?.id === agent.id;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => {
                      setSandboxAgentId(agent.id);
                      setSandboxPrompt(info.samplePrompt);
                    }}
                    className={`rounded-xl border p-4 text-right transition-colors space-y-1 ${
                      isSelected
                        ? "border-[#19d6c0] bg-[#171d38]"
                        : "border-[#272f52] bg-[#171d38]/60 hover:border-[#19d6c0]/50"
                    }`}
                  >
                    <p className="text-xs font-bold text-[#ffb648]">
                      {info.label}
                    </p>
                    <p className="text-sm font-bold text-[#eef0f9]">
                      {agent.name}
                    </p>
                    <p className="text-xs text-[#8690b8]">{info.description}</p>
                  </button>
                );
              })}
            </div>

            {activeSandboxAgent && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const promptToUse =
                    sandboxPrompt.trim() ||
                    CASUAL_TRACK_INFO[
                      activeSandboxAgent.exiledTrack || "casual_chat"
                    ].samplePrompt;
                  void onRunCasualTask(activeSandboxAgent.id, promptToUse);
                }}
                className="flex flex-col gap-3 sm:flex-row"
              >
                <input
                  type="text"
                  value={sandboxPrompt}
                  onChange={(e) => setSandboxPrompt(e.target.value)}
                  placeholder={
                    CASUAL_TRACK_INFO[
                      activeSandboxAgent.exiledTrack || "casual_chat"
                    ].samplePrompt
                  }
                  className="flex-1 min-h-[44px] rounded-xl border border-[#272f52] bg-[#171d38] px-3.5 py-2 text-sm text-[#eef0f9] placeholder:text-[#8690b8] focus:border-[#19d6c0] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isRunningCasualTask}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#ffb648] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0a0e1a] transition-opacity hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isRunningCasualTask
                      ? "جاري الرد..."
                      : `اختبار ${activeSandboxAgent.name} في التطبيق العام`}
                  </span>
                </button>
              </form>
            )}

            {casualReplies.length > 0 && (
              <div className="divide-y divide-[#272f52] rounded-xl border border-[#272f52] bg-[#0a0e1a]/60">
                {casualReplies.slice(0, 5).map((item) => (
                  <div key={item.id} className="p-4 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[#8690b8]">
                      <span>
                        <strong className="text-[#eef0f9]">
                          {item.agentName}
                        </strong>{" "}
                        · {CASUAL_TRACK_INFO[item.track].label}
                      </span>
                      <span className="tabular-nums">{item.timestamp}</span>
                    </div>
                    <p className="text-[#ffb648]">الطلب: {item.prompt}</p>
                    <p className="whitespace-pre-wrap leading-relaxed text-[#eef0f9]">
                      {item.reply}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Promotion & Transfer Audit Log */}
      <section className="rounded-2xl border border-[#272f52] bg-[#11162a] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <UserCheck
              className="h-5 w-5 text-[#19d6c0]"
              aria-hidden="true"
            />
            <h2 className="text-base font-bold text-[#eef0f9]">
              سجل الفحص الذاتي والترقيات والتنقلات
            </h2>
          </div>

          {agentAuditLog.length > 0 && (
            <button
              type="button"
              onClick={onClearAuditLog}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#272f52] bg-[#171d38] px-3 py-1.5 text-xs font-medium text-[#ff5a7a] hover:border-[#ff5a7a]/50 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>مسح السجل</span>
            </button>
          )}
        </div>

        {agentAuditLog.length === 0 ? (
          <p className="text-xs text-[#8690b8]">
            لم تُسجل أحداث بعد. نفّذ فحصاً ذاتياً أو ترقية أو نقل وكيل لتوثيق
            القرارات هنا.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="border-b border-[#272f52] text-[#8690b8]">
                  <th className="py-2.5 font-medium">الوكيل</th>
                  <th className="py-2.5 font-medium">الإجراء</th>
                  <th className="py-2.5 font-medium">التفاصيل</th>
                  <th className="py-2.5 font-medium">التوقيت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#272f52]/60">
                {agentAuditLog.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2.5 font-semibold text-[#eef0f9] whitespace-nowrap pl-3">
                      {ev.agentName}
                    </td>
                    <td
                      className={`py-2.5 font-bold whitespace-nowrap pl-3 ${
                        ev.action === "exile"
                          ? "text-[#ff5a7a]"
                          : ev.action === "promote" || ev.action === "restore"
                            ? "text-[#19d6c0]"
                            : "text-[#eef0f9]"
                      }`}
                    >
                      {ACTION_LABELS[ev.action]}
                    </td>
                    <td className="py-2.5 text-[#8690b8] leading-relaxed pl-3">
                      {ev.detail}
                    </td>
                    <td className="py-2.5 font-mono tabular-nums text-[#8690b8] whitespace-nowrap">
                      {ev.timestamp}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
