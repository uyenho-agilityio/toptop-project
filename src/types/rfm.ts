// The RFM segment cut-offs of one Business (spec m4-customers, Q-CUS-5).
export type RfmThresholds = {
  championRecency: number;
  championFrequency: number;
  loyalFrequency: number;
  atRiskRecency: number;
  atRiskFrequency: number;
  lostRecency: number;
  lostFrequency: number;
};
