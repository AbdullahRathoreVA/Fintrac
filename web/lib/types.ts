// Types mirror the FinTrac API responses (see backend/app/routers).

export type Role = "analyst" | "supervisor";
export type Band = "critical" | "high" | "medium";
export type AlertStatus = "new" | "in_review" | "escalated" | "cleared" | "referred";
export type Verdict = "likely_safe" | "suspicious" | "dangerous";

export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface UserSummary {
  id: number;
  name: string;
  role: Role;
}

export interface Transaction {
  id: string;
  customer_id: string;
  ts: string;
  merchant_id: string;
  category: string;
  channel: string;
  amount: number;
  device_id: string;
  city: string;
  payee_id: string | null;
  score: number | null;
  risk: number | null;
  anomaly_pct: number | null;
  source: string;
}

export interface TransactionWithAlert extends Transaction {
  alert_id: number | null;
}

export interface RelatedTransaction extends TransactionWithAlert {
  shared: "device" | "payee";
}

export interface AlertSummary {
  id: number;
  band: Band;
  status: AlertStatus;
  status_label: string;
  created_at: string;
  updated_at: string;
  assignee: { id: number; name: string } | null;
  notes: number;
  txn: Transaction;
}

export interface AlertList {
  total: number;
  items: AlertSummary[];
}

export interface Scores {
  score: number;
  risk: number;
  band: Band | null;
  anomaly_pct: number;
  baseline_lr: number;
}

export interface Factor {
  feature: string;
  label: string;
  value: string;
  typical: string;
  impact: number;
  direction: "raises" | "lowers";
}

export interface BaselineFactor {
  feature: string;
  label: string;
  impact: number;
}

export interface Explanation {
  method: string;
  expected_log_odds: number;
  factors: Factor[];
  baseline_factors: BaselineFactor[];
  disclaimer: string;
}

export interface CustomerProfile {
  id: string;
  home_city: string;
  account_opened: string;
  prior_transactions: number;
  median_amount: number;
  known_devices: string[];
  known_cities: string[];
}

export interface CaseNote {
  id: number;
  body: string;
  author: string;
  created_at: string;
}

export interface AuditEvent {
  action: string;
  detail: string;
  at: string;
  actor: string;
}

export interface AlertDetail {
  alert: AlertSummary;
  scores: Scores;
  explanation: Explanation;
  customer: CustomerProfile;
  timeline: Transaction[];
  related: RelatedTransaction[];
  notes: CaseNote[];
  events: AuditEvent[];
  allowed_transitions: AlertStatus[];
  statuses: Record<AlertStatus, string>;
}

export interface Dashboard {
  totals: { transactions: number; scored: number; alerts: number; open: number; customers: number };
  by_status: Record<AlertStatus, number>;
  by_band: Record<Band, number>;
  by_category: [string, number][];
  by_channel: [string, number][];
  alerts_per_day: [string, number][];
  exposure_pkr: number;
  period: { start: string; end: string };
}

export interface CustomerSummary {
  id: string;
  home_city: string;
  transactions: number;
  last_ts: string;
  main_device: string;
}

export interface CustomersResponse {
  customers: CustomerSummary[];
  categories: string[];
  channels: string[];
  cities: string[];
}

export interface ScoreRequest {
  customer_id: string;
  amount: number;
  category: string;
  channel?: string;
  device_id?: string;
  city?: string;
  payee_id?: string;
  minutes_after_last?: number;
  persist?: boolean;
}

export interface ScoreResponse {
  transaction: {
    txn_id: string;
    customer_id: string;
    ts: string;
    merchant_id: string;
    category: string;
    channel: string;
    amount: number;
    device_id: string;
    city: string;
    payee_id: string;
  };
  score: number;
  risk: number;
  band: Band | null;
  anomaly_pct: number;
  baseline_lr: number;
  alert_id: number | null;
  explanation: Explanation;
}

export interface LinkResult {
  url: string;
  host: string;
  domain: string;
  risk: number;
  verdict: Verdict;
  reasons: string[];
}

export interface ScamSignal {
  kind: string;
  label: string;
  matched: string[];
}

export interface MessageResult {
  risk: number;
  verdict: Verdict;
  links: LinkResult[];
  signals: ScamSignal[];
}

export interface LinkHistoryItem {
  kind: "url" | "message";
  input: string;
  risk: number;
  verdict: Verdict;
  at: string;
}

export interface Confusion {
  threshold: number;
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  precision: number;
  recall: number;
  f1: number;
  fpr: number;
  alerts_per_day: number;
}

export interface ModelMetrics {
  pr_auc: number;
  roc_auc: number;
  brier_calibrated: number;
  ece_calibrated: number;
  ece_raw: number | null;
  at_capacity: Confusion;
}

export interface WorkloadPoint extends Confusion {
  capacity_per_day: number;
}

export interface DatasetCard {
  name: string;
  rows: number;
  customers: number;
  merchants: number;
  devices: number;
  days: number;
  fraud: number;
  fraud_rate: number;
  imbalance_ratio: number;
  missing_values: Record<string, number>;
  by_scenario: Record<string, number>;
  amount_pkr: { legit_median: number; fraud_median: number };
  fraud_by_channel: Record<string, number>;
}

export interface SplitCard {
  scheme: string;
  train_days: [number, number];
  validation_days: [number, number];
  test_days: [number, number];
  rows: { train: number; validation: number; test: number };
  fraud: { train: number; validation: number; test: number };
  customers_in_train_and_test: number;
}

export interface ModelResponse {
  metrics: {
    dataset: DatasetCard;
    split: SplitCard;
    models: Record<string, ModelMetrics>;
    class_weighting: { scale_pos_weight: number; note: string };
    workload: WorkloadPoint[];
    recall_by_scenario: Record<string, number>;
    leakage: {
      temporal_split_pr_auc: number;
      random_split_pr_auc: number;
      customer_disjoint_split_pr_auc: number;
      with_leaky_customer_fraud_rate_pr_auc: number;
      excluded_columns: string[];
      id_or_label_columns_in_features: string[];
    };
    engine_parity: { max_abs_margin_diff: number; iforest_max_abs_diff: number };
    latency_ms: Record<string, number>;
    global_importance: { feature: string; label: string; mean_abs_shap: number }[];
    runtime_seconds: number;
  };
  links: {
    corpus: {
      urls: number;
      legit: number;
      scam: number;
      train: number;
      test: number;
      split: string;
      shared_domains_train_test: number;
    };
    test: { pr_auc: number; roc_auc: number; precision: number; recall: number; f1: number; fpr: number };
    weights: { feature: string; coef: number }[];
    examples: (LinkResult & { features: unknown })[];
    message_example: MessageResult;
  };
  curves: {
    pr: Record<string, [number, number][]>;
    calibration: Record<string, [number, number][]>;
  };
  thresholds: Record<Band, number>;
  features: { name: string; label: string }[];
  version: string;
  trained_at: string;
  analyst_decisions: { total: number; agree_with_ground_truth: number };
}
