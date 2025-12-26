// booking-times.js

console.log("[EXT] booking-times.js loaded");

const SLOT_STORAGE_KEY = "favoriteTimeSlots";

// CSS class 對應星期幾
const WEEKDAY_CLASS_MAP = {
  "fc-mon": "mon", // 週一
  "fc-tue": "tue", // 週二
  "fc-wed": "wed", // 週三
  "fc-thu": "thu", // 週四
  "fc-fri": "fri", // 週五
  "fc-sat": "sat", // 週六
  "fc-sun": "sun"  // 週日
};

// ---------- storage helper ----------

// 用 localStorage 版本，但回傳 Set
async function loadFavoriteSlots() {
  try {
    const raw = localStorage.getItem(SLOT_STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(arr);
  } catch (e) {
    console.error("[EXT] loadFavoriteSlots error", e);
    return new Set();
  }
}

async function saveFavoriteSlots(set) {
  try {
    const arr = Array.from(set);
    localStorage.setItem(SLOT_STORAGE_KEY, JSON.stringify(arr));
    console.log("[EXT] saveFavoriteSlots:", arr);
  } catch (e) {
    console.error("[EXT] saveFavoriteSlots error", e);
  }
}

// ---------- DOM helper ----------

function injectSlotStyles() {
  if (document.getElementById("ext-slot-style")) return;

  const style = document.createElement("style");
  style.id = "ext-slot-style";
  style.textContent = `
    .ext-slot-star-btn {
      position: absolute;
      top: 2px;
      right: 2px;
      width: 18px;
      height: 18px;
      padding: 0;
      margin: 0;
      border-radius: 50%;
      border: none;
      cursor: pointer;
      font-size: 10px;
      line-height: 18px;
      text-align: center;
      background: rgba(255, 255, 255, 0.8);
      color: #aaa;
      z-index: 10;
    }

    .ext-slot-star-btn.ext-on {
      background: #ffcc00;
      color: #000;
      box-shadow: 0 0 3px rgba(0,0,0,.3);
    }

    .ext-slot-subscribed-cell {
      box-shadow: 0 0 0 2px #ffcc00 inset;
    }

    .ext-slot-cell-wrapper {
      position: relative;
      width: 100%;
      height: 100%;
    }
  `;
  document.head.appendChild(style);
}

function getWeekdayFromCell(td) {
  for (const cls of td.classList) {
    if (WEEKDAY_CLASS_MAP[cls]) {
      return WEEKDAY_CLASS_MAP[cls];
    }
  }
  return null;
}

// 在表格中安裝星星按鈕
function enhanceBookingTable(favSet) {
  const table = document.getElementById("idTableSearch");
  if (!table) {
    console.log("[EXT] Booking table not found");
    return;
  }

  console.log("[EXT] Booking table found, enhancing...");

  const tbody = table.tBodies[0];
  if (!tbody) return;

  const rows = Array.from(tbody.rows);
  rows.forEach((row, rowIndex) => {
    const timeCell = row.querySelector("td.text-center");
    if (!timeCell) return;

    const timeText = timeCell.textContent.trim(); // 例如 "18:30"
    if (!timeText) return;

    // 這一列的所有 td（第一個是時間，其餘是星期一到星期日）
    const cells = row.querySelectorAll("td");
    if (cells.length <= 1) return;

    // 從 index=1 開始是各星期
    for (let i = 1; i < cells.length; i++) {
      const cell = cells[i];
      const weekday = getWeekdayFromCell(cell);
      if (!weekday) continue;

      // 確保 cell 內有一個 wrapper，方便絕對定位星星
      let wrapper = cell.querySelector(".ext-slot-cell-wrapper");
      if (!wrapper) {
        wrapper = document.createElement("div");
        wrapper.className = "ext-slot-cell-wrapper";
        // 把原本內容搬進去
        while (cell.firstChild) {
          wrapper.appendChild(cell.firstChild);
        }
        cell.appendChild(wrapper);
      }

      // 避免重複建立星星
      if (wrapper.querySelector(".ext-slot-star-btn")) continue;

      const key = `${weekday}|${timeText}`;

      const btn = document.createElement("button");
      btn.className = "ext-slot-star-btn";
      btn.title = `訂閱 ${weekday} ${timeText}`;

      function render() {
        const isOn = favSet.has(key);
        btn.textContent = isOn ? "★" : "☆";
        btn.classList.toggle("ext-on", isOn);
        cell.classList.toggle("ext-slot-subscribed-cell", isOn);
      }

      btn.addEventListener("click", async (ev) => {
        // 不要影響原本 createClassroom 的點擊
        ev.stopPropagation();
        ev.preventDefault();

        if (favSet.has(key)) {
          favSet.delete(key);
        } else {
          favSet.add(key);
        }
        await saveFavoriteSlots(favSet);
        render();
      });

      wrapper.appendChild(btn);
      render();
    }
  });

  console.log("[EXT] Booking table enhanced");
}

// 老師切換 / 週次切換時會重新 render table，用 observer 再跑一次
function setupTableObserver(favSet) {
  const container = document.getElementById("TeacherWeek") || document.body;

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.addedNodes.length > 0 || m.removedNodes.length > 0) {
        enhanceBookingTable(favSet);
        break;
      }
    }
  });

  observer.observe(container, {
    childList: true,
    subtree: true
  });

  console.log("[EXT] MutationObserver for booking table installed");
}

// 初始化
async function initBookingTimes() {
  console.log("[EXT] initBookingTimes start");

  injectSlotStyles();

  const favSet = await loadFavoriteSlots();

  // 有些時候 table 是 AJAX 載入，這裡多試幾次
  const tryEnhance = () => enhanceBookingTable(favSet);
  tryEnhance();
  setTimeout(tryEnhance, 1000);
  setTimeout(tryEnhance, 3000);

  setupTableObserver(favSet);

  console.log("[EXT] initBookingTimes done");
}



// 初始化
(async function init() {
    // 確保 DOM ready 後再跑
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initBookingTimes);
    } else {
        initBookingTimes();
    }
})();
