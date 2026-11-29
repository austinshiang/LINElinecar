/* 車源助手 2.0 設定 — 部署後只需要改這個檔案 */
window.APP_CONFIG = {
  // LINE Developers → LIFF 的 LIFF ID
  LIFF_ID: "2012846059-pznjyPpd",
  // Apps Script「部署為網頁應用程式」後取得的 /exec 網址（2.0 要建立新的部署，請換成新網址）
  API_URL: "https://script.google.com/macros/s/AKfycbyiCZCEa43rdcblT82TADMWER2qN_oSm-YXE57b_fRvgZMz94ZmmltPjz2V7MAhfDwFEA/exec",
  APP_NAME: "車源助手",
  // 拍照位置模板（順序即詳情頁顯示順序；後端 Code.gs 的 SLOTS 要保持一致）
  SLOTS: ["封面", "車頭", "車尾", "儀表板", "內裝", "左側", "右側", "引擎室", "其他"],
  // 發布時若缺少這些位置，會提醒（不會強制擋下）
  REQUIRED_SLOTS: ["封面", "車頭", "車尾", "儀表板"]
};
