// 設定。秘密(Password)や、窓口の URL はここに書かない。
// 窓口の URL と Password は、最初に一度だけ iPhone の画面で入力して、端末に保存する。
window.KUWAGATA_CONFIG = {
  // 前回の交換(なければ割出日)から、この月数がたったら「交換目安」の印を出す。
  EXCHANGE_ALERT_MONTHS: 3,
  // 「個体」として数える幼虫の状態
  ACTIVE_LARVA_STATES: ['卵', '幼虫', '蛹'],
  // 成虫として数える状態
  ACTIVE_ADULT_STATES: ['生存', '親種'],
  // 画面に出す名前
  APP_VERSION: '0.7.0 (設定の変更)'
};
