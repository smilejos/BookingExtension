// Content script that injects the interceptor into the page context
(function () {
  console.log("[CONTENT SCRIPT] Injecting interceptor into page...");

  // Create a script element that loads our external script file
  // This bypasses CSP inline script restrictions
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('intercept-injected.js');
  script.onload = function() {
    console.log("[CONTENT SCRIPT] Interceptor script loaded");
    this.remove(); // Clean up after loading
  };
  script.onerror = function() {
    console.error("[CONTENT SCRIPT] Failed to load interceptor script");
  };

  // Inject at the very beginning of the page
  (document.head || document.documentElement).appendChild(script);
  
  console.log("[CONTENT SCRIPT] Interceptor injection initiated");
})();
