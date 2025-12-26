// This script runs in the page context (not content script context)
// and can intercept the page's fetch/XHR calls
(function () {
  const TARGET_URL_KEYWORD = "Student/Booking2";
  const STORAGE_KEY = "oikid_day";

  console.log("[INTERCEPT INJECTED] Script loaded in page context");

  // 儲存資料到 localStorage
  function saveBookingInfo(day) {
    console.log("[INTERCEPT] Saving day:", day);
    localStorage.setItem(STORAGE_KEY, day);
  }

  // 解析 FormData 物件
  async function parseFormData(formData) {
    if (formData instanceof FormData) {
      const result = {};
      for (const [key, value] of formData.entries()) {
        result[key] = value;
      }
      return result;
    }
    return null;
  }

  // 解析 form-urlencoded 字串
  function parseFormBody(body) {
    try {
      const params = new URLSearchParams(body);
      return {
        id: params.get("id"),
        day: params.get("day")
      };
    } catch (e) {
      console.error("[INTERCEPT] Parse error:", e);
      return null;
    }
  }

  // -------------------------------
  // Hook fetch
  // -------------------------------
  const originalFetch = window.fetch;
  
  window.fetch = async function (...args) {
    const [input, init] = args;
    const url = typeof input === "string" ? input : input.url;
    
    // Log every fetch call to debug
    if (url && url.includes("oikid.com")) {
      console.log("[INTERCEPT] Fetch detected:", url);
    }
    
    // 如果是目標 URL，攔截並解析
    if (url && url.includes(TARGET_URL_KEYWORD) && init?.method === "POST") {
      console.log("[INTERCEPT] ✅ Matched API call:", url);
      
      const body = init.body;
      let parsed = null;

      // 處理 FormData
      if (body instanceof FormData) {
        parsed = await parseFormData(body);
        console.log("[INTERCEPT] FormData parsed:", parsed);
      }
      // 處理字串格式
      else if (typeof body === "string") {
        parsed = parseFormBody(body);
        console.log("[INTERCEPT] String body parsed:", parsed);
      }

      // 如果成功解析且有 day 參數，儲存
      if (parsed && parsed.day) {
        saveBookingInfo(parsed.day);
      }
    }

    return originalFetch.apply(this, args);
  };

  // -------------------------------
  // Hook XHR
  // -------------------------------
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this._ext = { method, url };
    
    if (url && url.includes("oikid.com")) {
      console.log("[INTERCEPT] XHR open:", method, url);
    }
    
    return originalOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (body) {
    if (
      this._ext &&
      this._ext.method === "POST" &&
      this._ext.url.includes(TARGET_URL_KEYWORD)
    ) {
      console.log("[INTERCEPT] ✅ XHR matched:", this._ext.url);
      
      let parsed = null;
      
      // 處理 FormData
      if (body instanceof FormData) {
        parsed = {};
        for (const [key, value] of body.entries()) {
          parsed[key] = value;
        }
        console.log("[INTERCEPT] XHR FormData parsed:", parsed);
      }
      // 處理字串格式
      else if (typeof body === "string") {
        parsed = parseFormBody(body);
        console.log("[INTERCEPT] XHR String body parsed:", parsed);
      }

      // 如果成功解析且有 day 參數，儲存
      if (parsed && parsed.day) {
        saveBookingInfo(parsed.day);
      }
    }

    return originalSend.call(this, body);
  };

  console.log("[INTERCEPT] ✅ Request interception enabled - watching for", TARGET_URL_KEYWORD);
})();
