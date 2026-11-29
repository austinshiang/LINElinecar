/* 車源助手 2.0 設定 — 部署後只需要改這個檔案 */
window.APP_CONFIG = {
  // LINE Developers → LIFF 的 LIFF ID
  LIFF_ID: "2012846059-pznjyPpd",
  // Apps Script「部署為網頁應用程式」後取得的 /exec 網址（2.0 要建立新的部署，請換成新網址）
  API_URL: "貼上新的 Apps Script /exec 網址",
  APP_NAME: "車源助手",
  // LINE 官方帳號的「基本 ID」（含 @，在 LINE Official Account Manager 首頁可看到）。邀請訊息會附上加好友連結
  OA_ID: "@貼上官方帳號基本ID",
  // 拍照位置模板（順序即詳情頁顯示順序；後端 Code.gs 的 SLOTS 要保持一致）
  SLOTS: ["封面", "車頭", "車尾", "儀表板", "內裝", "左側", "右側", "引擎室", "其他"]
};
