// teacher-star.js

const STORAGE_KEY = "favoriteTeachers";

function loadFavorites() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveFavorites(ids) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
}

// 從 idTeacher_2500 這種 id 抓出 teacherId (字串)
function getTeacherIdFromRow(row) {
  const id = row.id || "";
  const m = id.match(/^idTeacher_(\d+)$/);
  return m ? m[1] : null;
}

// 注入一些基本樣式
function injectStyles() {
  if (document.getElementById("ext-teacher-star-style")) return;

  const style = document.createElement("style");
  style.id = "ext-teacher-star-style";
  style.textContent = `
    .ext-teacher-star-btn {
      position: absolute;
      top: 4px;
      right: 4px;
      z-index: 9999;
      border: none;
      border-radius: 50%;
      width: 26px;
      height: 26px;
      cursor: pointer;
      font-size: 14px;
      line-height: 26px;
      text-align: center;
      background: rgba(255, 255, 255, 0.8);
      color: #999;
      padding: 0;
    }
    .ext-teacher-star-btn.ext-on {
      background: #ffcc00;
      color: #000;
      box-shadow: 0 0 4px rgba(0, 0, 0, .2);
    }
    .teacherList.ext-starred {
      background-color: #fff7cc !important;
      border-left: 4px solid #ffb400 !important;
    }
  `;
  document.head.appendChild(style);
}

// 把星星按鈕掛到一個 teacherList row 上
function enhanceTeacherRow(row, favoritesSet) {
  const teacherId = getTeacherIdFromRow(row);
  if (!teacherId) return;

  // 避免重複建立
  if (row.querySelector(".ext-teacher-star-btn")) {
    return;
  }

  // 確保能定位絕對位置
  const currentPos = window.getComputedStyle(row).position;
  if (currentPos === "static" || !currentPos) {
    row.style.position = "relative";
  }

  const btn = document.createElement("button");
  btn.className = "ext-teacher-star-btn";
  btn.title = "加入/取消收藏這位老師";

  function render() {
    const isFav = favoritesSet.has(teacherId);
    btn.textContent = isFav ? "★" : "☆";
    btn.classList.toggle("ext-on", isFav);
    row.classList.toggle("ext-starred", isFav);
  }

  // 初始狀態
  render();

  // 點擊切換收藏
  btn.addEventListener("click", async (ev) => {
    ev.stopPropagation();
    ev.preventDefault();

    if (favoritesSet.has(teacherId)) {
      favoritesSet.delete(teacherId);
    } else {
      favoritesSet.add(teacherId);
    }

    await saveFavorites(Array.from(favoritesSet));
    render();
  });

  // 把按鈕加到 row 裡面（最外層 div.teacherList）
  row.appendChild(btn);
}

// 處理目前頁面上所有 teacherList
function enhanceAllTeacherRows(favoritesSet) {
  const rows = document.querySelectorAll("#TeacherList .teacherList");
  rows.forEach((row) => enhanceTeacherRow(row, favoritesSet));
}

// 有些網站會用 AJAX 重新 render 老師列表，可以開 MutationObserver（可選）
function setupMutationObserver(favoritesSet) {
  const container = document.getElementById("TeacherList");
  if (!container) return;

  const observer = new MutationObserver(() => {
    enhanceAllTeacherRows(favoritesSet);
  });

  observer.observe(container, {
    childList: true,
    subtree: true,
  });
}

// 初始化
(async function init() {
  injectStyles();

  const favorites = await loadFavorites();
  const favoritesSet = new Set(favorites.map(String));

  enhanceAllTeacherRows(favoritesSet);
  setupMutationObserver(favoritesSet);
})();
