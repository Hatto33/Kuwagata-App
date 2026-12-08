// 設定。秘密(Password)はここに書かない。Password は、最初に一度だけ iPhone の画面で入力して、端末に保存する。
// 窓口の URL は、Password がないと何も返さないので、ここに置いてよい(空にすると、URL も画面で入力する)。
window.KUWAGATA_CONFIG = {
  DEFAULT_URL: 'https://script.google.com/macros/s/AKfycbzu7XzuTD5fw9p2mS-K3zzjxYBN69J71f75HvkiEIWIfJ_YSdQxj-JAn9R2WbPnetSV/exec',
  // 前回の交換(なければ割出日)から、この月数がたったら「交換目安」の印を出す。
  EXCHANGE_ALERT_DAYS: 90,   // 前回の交換から「要対応」までの日数(設定シートの「目安」があればそちら)
  SPLIT_DUE_DAYS: 45,    // 産卵セットから「割出の時期」までの日数(設定シートの「割出の目安」があればそちら)
  SPLIT_LATE_DAYS: 60,   // これを過ぎたら「遅れ」
  // 「個体」として数える幼虫の状態
  ACTIVE_LARVA_STATES: ['卵', '幼虫', '蛹'],
  // 成虫として数える状態
  ACTIVE_ADULT_STATES: ['生存', '親種'],
  // 画面に出す名前
  APP_VERSION: '0.16.0 (設定を折りたたみに・交換の目安も日数で変えられる)'
};
