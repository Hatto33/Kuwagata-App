// 設定。秘密(Password)はここに書かない。Password は、最初に一度だけ iPhone の画面で入力して、端末に保存する。
// 窓口の URL は、Password がないと何も返さないので、ここに置いてよい(空にすると、URL も画面で入力する)。
window.KUWAGATA_CONFIG = {
  DEFAULT_URL: 'https://script.google.com/macros/s/AKfycbzu7XzuTD5fw9p2mS-K3zzjxYBN69J71f75HvkiEIWIfJ_YSdQxj-JAn9R2WbPnetSV/exec',
  // 前回の交換(なければ割出日)から、この月数がたったら「交換目安」の印を出す。
  EXCHANGE_ALERT_MONTHS: 3,
  SPLIT_WAIT_MONTHS: 3,   // 産卵セットから割出までの目安(月)
  // 「個体」として数える幼虫の状態
  ACTIVE_LARVA_STATES: ['卵', '幼虫', '蛹'],
  // 成虫として数える状態
  ACTIVE_ADULT_STATES: ['生存', '親種'],
  // 画面に出す名前
  APP_VERSION: '0.14.0 (ホームに予定・メール配信を外した)'
};
