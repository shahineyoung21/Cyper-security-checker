export type WorkspaceTab =
  | "chat"
  | "scanner"
  | "guardian"
  | "memory"
  | "agents";

export type Severity = "critical" | "high" | "medium" | "low";

export interface ScannedFileItem {
  id: string;
  name: string;
  relativePath: string;
  size: number;
  mimeType: string;
  kind: "text" | "media" | "binary";
  content?: string;
  base64Data?: string;
  localFindings: LocalFinding[];
}

export interface LocalFinding {
  id: string;
  ruleId: string;
  title: string;
  severity: Severity;
  filePath: string;
  lineNumber?: number;
  excerpt: string;
  mitreTactic: string;
  recommendation: string;
}

export interface DeepAuditFinding {
  title: string;
  severity: Severity;
  filePath: string;
  mitreTactic: string;
  description: string;
  remediation: string;
}

export interface AgentVote {
  score: number;
  verdict: string;
}

export interface ReactStep {
  phase: string;
  detail: string;
}

export interface DeepAuditReport {
  overallVerdict: "safe" | "warning" | "critical";
  riskScore: number;
  executiveSummary: string;
  spokenSummary: string;
  consensusVotes: {
    codeAuditor: AgentVote;
    leakHunter: AgentVote;
    threatAnalyst: AgentVote;
  };
  reactTrace: ReactStep[];
  findings: DeepAuditFinding[];
  hardeningRules: string[];
}

export type ChatSkillMode = "security" | "research" | "tech" | "strategy";

export type OfficerVoiceProfileId =
  | "yaya_warm"
  | "commander_firm"
  | "calm_analyst";

export interface LinkHeuristicFinding {
  url: string;
  flags: string[];
  riskLevel: "safe" | "suspicious" | "high";
}

export interface ChatSourceLink {
  url: string;
  title?: string;
}

export interface SentinelMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
  attachedNames?: string[];
  skillMode?: ChatSkillMode;
  sources?: ChatSourceLink[];
  thoughtSummary?: string;
  linkAlerts?: LinkHeuristicFinding[];
  feedback?: "helpful" | "needs_work";
  audioBase64?: string;
  audioMimeType?: string;
  isError?: boolean;
}

export interface EpisodicIncident {
  id: string;
  timestamp: string;
  targetSummary: string;
  verdict: "safe" | "warning" | "critical";
  riskScore: number;
  findingsCount: number;
  topMitreTactics: string[];
}

export interface BayesianBelief {
  id: string;
  topic: string;
  domain: ChatSkillMode;
  confidence: number;
  successCount: number;
  failureCount: number;
  updatedAt: string;
}

export interface AgentMemoryState {
  totalScans: number;
  threatsBlocked: number;
  episodicIncidents: EpisodicIncident[];
  learnedPatterns: string[];
  bayesianBeliefs?: BayesianBelief[];
}

export type AgentId = "officer" | "codeAuditor" | "leakHunter" | "threatAnalyst";

export type AgentRank = "trainee" | "junior" | "senior" | "lead";

export type AgentStatus = "active" | "lazy" | "offline" | "exiled";

export type CasualAppTrack = "casual_chat" | "cooking" | "hairstyling";

export interface AgentDiagnosticResult {
  checkedAt: string;
  latencyMs: number;
  accuracyScore: number;
  passed: boolean;
  statusVerdict: "active" | "lazy" | "offline";
  summary: string;
  testPrompt: string;
  agentSampleResponse: string;
}

export interface AgentRoomProfile {
  id: AgentId;
  name: string;
  englishRole: string;
  isOfficer: boolean;
  roomLabel: string;
  specialty: string;
  rank: AgentRank;
  status: AgentStatus;
  exiledTrack?: CasualAppTrack;
  lastCheck?: AgentDiagnosticResult;
}

export interface AgentAuditEvent {
  id: string;
  timestamp: string;
  agentId: AgentId;
  agentName: string;
  action: "self_check" | "promote" | "exile" | "restore";
  detail: string;
}

export interface VaultAuthConfig {
  salt: string;
  hash: string;
  updatedAt: string;
}

export interface CasualSandboxReply {
  id: string;
  agentId: AgentId;
  agentName: string;
  track: CasualAppTrack;
  prompt: string;
  reply: string;
  timestamp: string;
}

