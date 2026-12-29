export type UserRole = 'senior' | 'family' | 'trusted';

export type EmergencyStatus =
  | 'normal'
  | 'countdown'
  | 'inactivity_check'
  | 'emergency'
  | 'rescued';

export type AlertKind =
  | 'sos_manual'
  | 'fall_detected'
  | 'inactivity'
  | 'mass_alert';
