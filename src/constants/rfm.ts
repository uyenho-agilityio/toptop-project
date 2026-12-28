// RFM rules (spec m4-customers, Q-CUS-5, design rounds 1 to 3). Scores run from 1 to 5 by quintile.
export const RFM_SCORE_MAX = 5;

// A platform with fewer buyers than this is marked "little data".
export const RFM_MIN_BUYERS = 20;

// The default segment cut-offs. Each Business can change them on the threshold table.
export const RFM_CHAMP_R_DEFAULT = 4;
export const RFM_CHAMP_F_DEFAULT = 4;
export const RFM_LOYAL_F_DEFAULT = 4;
export const RFM_RISK_R_DEFAULT = 2;
export const RFM_RISK_F_DEFAULT = 3;
export const RFM_LOST_R_DEFAULT = 1;
export const RFM_LOST_F_DEFAULT = 2;

// Customer lifetime value needs this many days of keyed orders before it is shown (Q-CUS-6).
export const CLV_MIN_KEYED_DAYS = 90;
