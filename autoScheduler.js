
function loadSubscribedTeachers(){
  try {
    return JSON.parse(localStorage.getItem("favoriteTeachers")||"[]");
  } catch(e){
    return [];
  }
}
// Timeslots were originally parsed with default {} which breaks Array.prototype.includes.
// Accept either an array ["mon|09:00", ...] or an object {"mon|09:00":true,...} and normalize to array.
function loadSubscribedTimeslots(){
  const raw = localStorage.getItem("favoriteTimeSlots");
  try {
    const parsed = JSON.parse(raw||"[]");
    if(Array.isArray(parsed)) return parsed;
    if(parsed && typeof parsed === "object") return Object.keys(parsed);
    return [];
  } catch(e){
    return [];
  }
}

async function fetchTeacherWeek(teacherId,day){
  const f=new FormData();
  f.append("id",teacherId); f.append("day",day);
  const r=await fetch("https://www.oikid.com/?a=Student/Booking2&b=Week",{method:"POST",body:f,credentials:"include"});
  const j=await r.json(); return j.Data.Week;
}

const WEEKDAY_LABEL_MAP = {
  "一": "mon",
  "二": "tue",
  "三": "wed",
  "四": "thu",
  "五": "fri",
  "六": "sat",
  "日": "sun",
};

// Decode \uXXXX sequences present in server-returned HTML (e.g. "\u53ef\u8a02\u8ab2")
function decodeUnicodeEscapes(str){
  return str.replace(/\\u([0-9a-fA-F]{4})/g, (_,hex)=>String.fromCharCode(parseInt(hex,16)));
}

// Normalize booking label (handles escaped unicode & trim)
function normalizeBookingLabel(text){
  if(!text) return "";
  const cleaned = decodeUnicodeEscapes(text.trim());
  // Some nodes contain nested <div>, keep only first non-empty line
  const firstLine = cleaned.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)[0] || cleaned;
  return firstLine;
}

function extractClassroomId(el) {
  // el 是 .booked1，或是包含 .booked1 的 td
  const target = el.classList?.contains("booked1")
    ? el
    : el.querySelector(".booked1");

  if (!target) return null;

  const onclick = target.getAttribute("onclick") || "";
  // 從 createClassroom(86830398, ... 裡抓出第一個數字
  const m = onclick.match(/createClassroom\((\d+),/);
  return m ? m[1] : null;
}

async function createClassroom(id, retryCount = 0, maxRetries = 3) {
    try {
        const f = new FormData();
        f.append("id", id);

        const res = await fetch(
            "https://www.oikid.com/?a=Student/Booking2&b=CreateClassroom",
            { method: "POST", body: f, credentials: "include" }
        );

        const json = await res.json();

        // If booking failed and we haven't exceeded max retries, retry after 100ms
        if (!json.Result && retryCount < maxRetries) {
            console.log(`[BOOKING] Class ${id} failed, retrying in 100ms... (attempt ${retryCount + 1}/${maxRetries})`);
            await new Promise(resolve => setTimeout(resolve, 100));
            return createClassroom(id, retryCount + 1, maxRetries);
        }

        // Return result for batch processing
        return {
            id,
            success: json.Result,
            data: json,
            needPoints: json.Data?.NeedPoints,
            remainingPoints: json.Data?.RemainingPoint,
            message: json.Message,
            retries: retryCount
        };
    } catch (error) {
        // If network error and we haven't exceeded max retries, retry after 100ms
        if (retryCount < maxRetries) {
            console.error(`[BOOKING] Error booking class ${id}, retrying in 100ms... (attempt ${retryCount + 1}/${maxRetries}):`, error);
            await new Promise(resolve => setTimeout(resolve, 100));
            return createClassroom(id, retryCount + 1, maxRetries);
        }

        console.error(`[BOOKING] Error booking class ${id} after ${retryCount} retries:`, error);
        return {
            id,
            success: false,
            error: error.message,
            retries: retryCount
        };
    }
}

async function checkTeacherSchedule(teacherId, day) {
  const html = await fetchTeacherWeek(teacherId, day);
  const doc = new DOMParser().parseFromString(html, "text/html");
  const table = doc.querySelector("table");
  if (!table) return [];

  const availableClassIds = [];
  const subs = loadSubscribedTimeslots();
  const ths = table.querySelectorAll("th");

  table.querySelectorAll("tr").forEach(tr => {
    const time = tr.children[0]?.textContent?.trim();
    if (!time) return;

    [...tr.children].forEach((td, i) => {
      if (i === 0) return;
      const weekday = ths[i]?.textContent?.match(/\((.)\)/)?.[1];
      if (!weekday) return;

      if (!subs.includes(`${WEEKDAY_LABEL_MAP[weekday]}|${time}`)) return;

      // 專門找裡面的 booked1
      const bookedDiv = td.querySelector(".booked1");
      if (!bookedDiv) return; // 空白或不可預約

      const rawLabel = bookedDiv.textContent || "";
      const label = normalizeBookingLabel(rawLabel);

      // 支援 Unicode 轉換後的文字
      if (label === "可訂課" || label === "可預約") {
        const cid = extractClassroomId(bookedDiv);
        if (cid) {
          console.log(`[FOUND] Available class: ${cid} at ${weekday} ${time} (Teacher: ${teacherId})`);
          availableClassIds.push({
            id: cid,
            teacherId,
            weekday,
            time,
            slot: `${weekday} ${time}`
          });
        }
      }
    });
  });

  return availableClassIds;
}
function writeLog(msg, color = "black") {
    let box = document.querySelector(".point-text-box");
    // 若不存在，建立一個
    if (!box) {
        box = document.createElement("div");
        box.className = "point-text-box";
        box.style.marginTop = "20px";
        box.style.padding = "10px";
        box.style.border = "1px solid #ccc";
        document.body.appendChild(box);
    }

    const line = document.createElement("div");
    line.style.color = color;
    line.style.margin = "4px 0";
    line.textContent = msg;

    box.appendChild(line);
}

async function startAutoBooking() {
    const teachers = loadSubscribedTeachers();
    const day = localStorage.getItem("oikid_day");
    let box = document.querySelector(".point-text-box");
    if (!box) {
        box = document.createElement("div");
        box.className = "point-text-box";
        box.style.marginTop = "20px";
        box.style.padding = "10px";
        box.style.border = "1px solid #ccc";
        document.body.appendChild(box);
    }
    box.innerHTML = "";

    if (!teachers.length) {
        writeLog("⚠️ 沒有訂閱教師", "red");
        return;
    }

    if (!day) {
        writeLog("⚠️ 沒有日期資料，請先切換日期", "red");
        return;
    }

    writeLog("🚀 開始檢查課表…", "blue");

    // Step 1: 收集所有可預約的課程 ID
    const allAvailableClasses = [];
    
    for (const teacherId of teachers) {
        writeLog(`🔍 檢查老師 ID=${teacherId} 的課表…`, "#444");
        try {
            const classes = await checkTeacherSchedule(teacherId, day);
            allAvailableClasses.push(...classes);
            writeLog(`   找到 ${classes.length} 個可預約時段`, "#666");
        } catch (error) {
            writeLog(`   ❌ 檢查老師 ${teacherId} 時發生錯誤: ${error.message}`, "red");
            console.error(`[ERROR] Teacher ${teacherId}:`, error);
        }
    }

    if (allAvailableClasses.length === 0) {
        writeLog("😢 沒有找到可預約的課程", "orange");
        return;
    }

    writeLog(`\n📋 總共找到 ${allAvailableClasses.length} 個可預約課程`, "blue");
    
    // 隨機打亂課程順序，避免多個分頁同時搶同一個課程
    const shuffledClasses = [...allAvailableClasses].sort(() => Math.random() - 0.5);
    writeLog("🔀 已隨機打亂訂課順序（避免多分頁衝突）", "#666");
    writeLog("⚡ 開始依序訂課…", "blue");

    // Step 2: 依序發送訂課請求 (避免 cookie 衝突)
    const results = [];
    
    for (let i = 0; i < shuffledClasses.length; i++) {
        const classInfo = shuffledClasses[i];
        writeLog(`[${i + 1}/${shuffledClasses.length}] 正在預約課程 ${classInfo.id} (${classInfo.slot})...`, "#666");
        
        try {
            const result = await createClassroom(classInfo.id);
            results.push({ 
                status: "fulfilled", 
                value: { ...result, ...classInfo } 
            });
            
            // 顯示即時結果
            if (result.success) {
                const pointsInfo = result.needPoints 
                    ? ` (花費 ${result.needPoints} 點，剩餘 ${result.remainingPoints} 點)` 
                    : '';
                writeLog(`   ✅ 成功${pointsInfo}`, "green");
            } else {
                const reason = result.message || result.error || "未知錯誤";
                writeLog(`   ❌ 失敗: ${reason}`, "red");
            }
        } catch (error) {
            results.push({ 
                status: "rejected", 
                reason: error.message,
                classInfo 
            });
            writeLog(`   ❌ 異常: ${error.message}`, "red");
        }
        
        // 每次請求之間等待 150ms，避免請求過快
        if (i < shuffledClasses.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 150));
        }
    }

    // Step 3: 統計結果
    let successCount = 0;
    let failCount = 0;

    writeLog("\n📊 訂課總結：", "blue");

    results.forEach((result, index) => {
        if (result.status === "fulfilled") {
            const booking = result.value;
            if (booking.success) {
                successCount++;
            } else {
                failCount++;
            }
        } else {
            failCount++;
        }
    });

    // Step 4: 顯示總結
    writeLog("\n" + "=".repeat(50), "#ccc");
    writeLog(`🎯 訂課完成！`, "blue");
    writeLog(`   ✅ 成功: ${successCount} 個`, "green");
    writeLog(`   ❌ 失敗: ${failCount} 個`, failCount > 0 ? "red" : "#666");
    writeLog(`   📝 總計: ${results.length} 個`, "#444");
}
