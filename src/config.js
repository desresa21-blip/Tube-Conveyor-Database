export const TOTAL_GALLERIES = 249;
export const TOTAL_PPS = 10;

export const STOCK_CATEGORIES = [
  'Normal|Baru',
  'Normal|Refurbish',
  'Heavy|Baru',
  'Heavy|Refurbish'
];

export const FAILURE_MODES = [
  'Bearing Macet/Noise',
  'Shell/Rubber Aus',
  'Seal Bocor',
  'Bracket/Shaft',
  'Preventive'
];

export const FINDING_SYMPTOMS = [
  'Abnormal Noise',
  'Panas / Seret',
  'Aus / Getar',
  'Belt Gesek / Tracking'
];

// Fig. 41: Two vertical hexagons, clockwise starting at 12 o'clock.
// Upper strand (conveying direction 'a'): Idler 1..6
// Lower strand (return direction 'b'): Idler 7..12
export const HEX_SLOTS = [
  { num: 1, cx: 160, cy: 56, rot: 0, strand: 'Upper', side: 'Tengah' },
  { num: 2, cx: 212, cy: 86, rot: 60, strand: 'Upper', side: 'Kanan' },
  { num: 3, cx: 212, cy: 146, rot: 120, strand: 'Upper', side: 'Kanan' },
  { num: 4, cx: 160, cy: 176, rot: 0, strand: 'Upper', side: 'Tengah' },
  { num: 5, cx: 108, cy: 146, rot: 60, strand: 'Upper', side: 'Kiri' },
  { num: 6, cx: 108, cy: 86, rot: 120, strand: 'Upper', side: 'Kiri' },
  { num: 7, cx: 160, cy: 248, rot: 0, strand: 'Lower', side: 'Tengah' },
  { num: 8, cx: 212, cy: 278, rot: 60, strand: 'Lower', side: 'Kanan' },
  { num: 9, cx: 212, cy: 338, rot: 120, strand: 'Lower', side: 'Kanan' },
  { num: 10, cx: 160, cy: 368, rot: 0, strand: 'Lower', side: 'Tengah' },
  { num: 11, cx: 108, cy: 338, rot: 60, strand: 'Lower', side: 'Kiri' },
  { num: 12, cx: 108, cy: 278, rot: 120, strand: 'Lower', side: 'Kiri' }
];

export const DEFAULT_SETTINGS = {
  total_galleries: TOTAL_GALLERIES,
  total_pps: TOTAL_PPS,
  left_label: 'Sisi Barat',
  right_label: 'Sisi Timur',
  gas_url: 'https://script.google.com/macros/s/AKfycbwXODSMmDVAmAZl8ZfwG_HdDV5CbCFT4HFGPA-PjgZ_HYl29yobRr6h_-TtN7oL4PCS/exec'
};
