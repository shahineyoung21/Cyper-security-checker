import { AlertTriangle, X } from "lucide-react";
import { AgentRoomsPanel } from "./components/AgentRoomsPanel";
import { ChatWorkspace } from "./components/ChatWorkspace";
import { DeviceGuardianPanel } from "./components/DeviceGuardianPanel";
import { MemoryPanel } from "./components/MemoryPanel";
import { ScannerWorkspace } from "./components/ScannerWorkspace";
import { SentinelHeader } from "./components/SentinelHeader";
import { useCyberSentinel } from "./hooks/useCyberSentinel";

export function App() {
  const {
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
    hasVaultPassword,
    vaultUpdatedAt,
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
  } = useCyberSentinel();

  const exiledAgentNames = agentRoster
    .filter((a) => !a.isOfficer && a.status === "exiled")
    .map((a) => a.name);

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-[#eef0f9]">
      <SentinelHeader activeTab={activeTab} onSelectTab={setActiveTab} />

      <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-5 pb-24 md:pb-10 space-y-4">
        {errorMsg && (
          <div
            role="alert"
            className="flex items-center justify-between gap-4 rounded-xl border border-[#ff5a7a]/40 bg-[#ff5a7a]/10 px-4 py-3 text-sm text-[#ff5a7a]"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="إغلاق التنبيه"
              className="text-[#ff5a7a] hover:opacity-80"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {activeTab === "chat" && (
          <ChatWorkspace
            messages={messages}
            attachedFiles={attachedFiles}
            isSending={isSending}
            isRecording={isRecording}
            isTranscribing={isTranscribing}
            chatSkillMode={chatSkillMode}
            speakingMessageId={speakingMessageId}
            loadingSpeechId={loadingSpeechId}
            onChangeSkillMode={setChatSkillMode}
            onClearChat={clearChat}
            onAttachFiles={attachFiles}
            onRemoveFile={removeAttachedFile}
            onSendMessage={sendChatMessage}
            onRateReply={rateChatReply}
            onSpeakMessage={speakMessage}
            onStartRecording={startVoiceRecording}
            onStopRecording={stopVoiceRecording}
            onOpenScanner={() => setActiveTab("scanner")}
          />
        )}

        {activeTab === "scanner" && (
          <ScannerWorkspace
            attachedFiles={attachedFiles}
            deepReport={deepReport}
            isAnalyzing={isAnalyzing}
            exiledAgentNames={exiledAgentNames}
            onAttachFiles={attachFiles}
            onRemoveFile={removeAttachedFile}
            onClearAttachments={clearAttachments}
            onRunDeepAudit={runDeepAudit}
            onSpeakSummary={async (text) => {
              await speakMessage(`audit-summary-${Date.now()}`, text);
            }}
            onAskAgentAboutFile={(file) => {
              setActiveTab("chat");
              void sendChatMessage(
                `افحص الملف "${file.relativePath}" بالتفصيل واكشف أي ثغرات أو محاولات تسريب بيانات وكيفية تحصينه.`
              );
            }}
          />
        )}

        {activeTab === "guardian" && (
          <DeviceGuardianPanel
            onEscalateToAgent={(prompt) => {
              setActiveTab("chat");
              void sendChatMessage(prompt);
            }}
          />
        )}

        {activeTab === "memory" && (
          <MemoryPanel memory={memory} onClearMemory={clearMemory} />
        )}

        {activeTab === "agents" && (
          <AgentRoomsPanel
            hasVaultPassword={hasVaultPassword}
            vaultUpdatedAt={vaultUpdatedAt}
            isVaultUnlocked={isVaultUnlocked}
            onSetupPassword={setupVaultPassword}
            onUnlockVault={unlockVault}
            onChangePassword={changeVaultPassword}
            onLockVault={lockVault}
            agentRoster={agentRoster}
            agentAuditLog={agentAuditLog}
            checkingAgentIds={checkingAgentIds}
            isCheckingAllAgents={isCheckingAllAgents}
            casualReplies={casualReplies}
            isRunningCasualTask={isRunningCasualTask}
            onRunSelfCheck={runAgentSelfCheck}
            onRunAllSelfChecks={runAllAgentsSelfCheck}
            onPromoteAgent={promoteAgent}
            onExileAgent={exileAgent}
            onRestoreAgent={restoreAgent}
            onRunCasualTask={runCasualSandboxTask}
            onClearAuditLog={clearAgentAuditLog}
            officerVoiceProfile={officerVoiceProfile}
            onChangeOfficerVoice={setOfficerVoiceProfile}
            onTestOfficerVoice={testOfficerVoice}
            isTestingOfficerVoice={loadingSpeechId === "officer-voice-test"}
            isPlayingOfficerVoice={speakingMessageId === "officer-voice-test"}
            onStopVoice={stopSpeech}
          />
        )}
      </main>
    </div>
  );
}

export default App;
