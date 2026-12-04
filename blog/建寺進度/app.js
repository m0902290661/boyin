document.addEventListener("DOMContentLoaded", async () => {
    const timeline = document.getElementById("history-timeline");
    const yearNav = document.getElementById("year-nav");
    const loadMoreBtn = document.getElementById("load-more-btn");
    const noMoreMsg = document.getElementById("no-more-msg");

    const keywordInput = document.getElementById("search-keyword");
    const startDateInput = document.getElementById("start-date");
    const endDateInput = document.getElementById("end-date");
    const searchBtn = document.getElementById("search-btn");
    const resetBtn = document.getElementById("reset-btn");

    const PAGE_SIZE = 2; 
    let currentPage = 0;
    let rawUpdates = [];
    let filteredUpdates = [];

    try {
        const response = await fetch("updates.json");
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        rawUpdates = await response.json();
        filteredUpdates = [...rawUpdates];

        buildYearNav(rawUpdates);
        renderNextPage();

        loadMoreBtn.addEventListener("click", () => renderNextPage());
        searchBtn.addEventListener("click", () => handleSearch());
        resetBtn.addEventListener("click", () => handleReset());

        // 支援按下 Enter 鍵搜尋
        keywordInput.addEventListener("keypress", (e) => {
            if (e.key === "Enter") handleSearch();
        });

    } catch (error) {
        console.error("無法載入進度資料：", error);
        timeline.innerHTML = `<p class="text-center" style="color: red;">載入進度資料失敗，請重新整理頁面。</p>`;
        loadMoreBtn.style.display = "none";
    }

    // --- 功能函式 ---

    // 1. 動態生成年份導覽列
    function buildYearNav(data) {
        const years = [...new Set(data.map(item => {
            const match = item.date.match(/(\d{4}年|\d+年)/);
            return match ? match[1] : null;
        }).filter(Boolean))];

        yearNav.innerHTML = `<span class="nav-label">年份快速跳轉：</span>`;
        years.forEach(year => {
            const btn = document.createElement("button");
            btn.className = "nav-year-btn";
            btn.textContent = year;
            btn.addEventListener("click", () => scrollToYear(year));
            yearNav.appendChild(btn);
        });
    }

    // 2. 渲染下一頁資料
    function renderNextPage() {
        const start = currentPage * PAGE_SIZE;
        const end = start + PAGE_SIZE;
        const pageData = filteredUpdates.slice(start, end);
        const keyword = keywordInput.value.trim();

        if (currentPage === 0 && filteredUpdates.length === 0) {
            timeline.innerHTML = `<p class="text-center" style="grid-column: 1/-1; padding: 40px; color: #666;">查無符合條件的進度紀錄。</p>`;
            loadMoreBtn.style.display = "none";
            noMoreMsg.style.display = "none";
            return;
        }

        pageData.forEach(item => {
            const historyItem = document.createElement("div");
            historyItem.className = "history-item";
            
            const yearMatch = item.date.match(/(\d{4}年|\d+年)/);
            if (yearMatch) {
                historyItem.setAttribute("data-year", yearMatch[1]);
            }

            // 內文渲染與關鍵字高亮
            const contentHTML = item.content.map(p => {
                let text = p.replace(/\n/g, "<br>");
                if (keyword) {
                    const regex = new RegExp(`(${escapeRegExp(keyword)})`, "gi");
                    text = text.replace(regex, "<mark>$1</mark>");
                }
                return `<p>${text}</p>`;
            }).join("");

            // 圖片矩陣
            let photosHTML = "";
            if (item.imgCount > 0 && item.imgPrefix) {
                let imgTags = "";
                for (let i = 1; i <= item.imgCount; i++) {
                    imgTags += `<img src="${item.imgPrefix}${i}${item.imgExt}" alt="${item.date} 紀錄 ${i}" loading="lazy">`;
                }
                photosHTML = `<div class="photo-grid">${imgTags}</div>`;
            }

            historyItem.innerHTML = `
                <div class="history-date">${item.date}</div>
                <div class="history-content">
                    ${contentHTML}
                    ${photosHTML}
                </div>
            `;

            timeline.appendChild(historyItem);
        });

        currentPage++;

        if (currentPage * PAGE_SIZE >= filteredUpdates.length) {
            loadMoreBtn.style.display = "none";
            noMoreMsg.style.display = filteredUpdates.length > 0 ? "block" : "none";
        } else {
            loadMoreBtn.style.display = "inline-block";
            noMoreMsg.style.display = "none";
        }
    }

    // 3. 搜尋處理邏輯
    function handleSearch() {
        const keyword = keywordInput.value.trim().toLowerCase();
        const startDateVal = startDateInput.value;
        const endDateVal = endDateInput.value;

        filteredUpdates = rawUpdates.filter(item => {
            // 關鍵字比對（標題日期與內容）
            const textMatch = !keyword || 
                item.date.toLowerCase().includes(keyword) || 
                item.content.some(p => p.toLowerCase().includes(keyword));

            // 日期區間比對
            const itemDates = parseDatesFromText(item.date);
            let dateMatch = true;

            if (startDateVal || endDateVal) {
                if (itemDates.length === 0) {
                    dateMatch = false;
                } else {
                    const startFilter = startDateVal ? new Date(startDateVal) : new Date("1970-01-01");
                    const endFilter = endDateVal ? new Date(endDateVal) : new Date("2099-12-31");
                    
                    // 只要進度項目的日期涵蓋範圍與篩選區間有重疊即符合
                    dateMatch = itemDates.some(d => d >= startFilter && d <= endFilter);
                }
            }

            return textMatch && dateMatch;
        });

        // 重置 timeline 容器與分頁狀態
        timeline.innerHTML = "";
        currentPage = 0;
        renderNextPage();
    }

    // 4. 清除條件
    function handleReset() {
        keywordInput.value = "";
        startDateInput.value = "";
        endDateInput.value = "";
        filteredUpdates = [...rawUpdates];
        timeline.innerHTML = "";
        currentPage = 0;
        renderNextPage();
    }

    // 5. 將字串中的民國年/西元年日期拆解為 Date 物件
    function parseDatesFromText(dateStr) {
        const dates = [];
        // 抓取格式如：115年7月3日、2026年8月24日、115年4月
        const regex = /(?:(\d{3,4})年)?(?:(\d{1,2})月)?(?:(\d{1,2})日)?/g;
        let match;
        
        let currentYear = 2026; // 預設參考年份

        // 提取字串中出現的所有西元年或民國年
        const yearMatches = dateStr.match(/(\d{3,4})年/g);
        
        const yearMonths = dateStr.match(/(\d{1,2})月(\d{1,2})日?/g);
        
        if (yearMatches) {
            yearMatches.forEach(yStr => {
                let y = parseInt(yStr);
                if (y < 1000) y += 1911; // 民國轉西元
                currentYear = y;
            });
        }

        // 解析具體月份與日期
        const mMatches = [...dateStr.matchAll(/(\d{1,2})月(?:(\d{1,2})日)?/g)];
        if (mMatches.length > 0) {
            mMatches.forEach(m => {
                const month = parseInt(m[1]) - 1;
                const day = m[2] ? parseInt(m[2]) : 1;
                dates.push(new Date(currentYear, month, day));
            });
        } else if (yearMatches) {
            dates.push(new Date(currentYear, 0, 1));
        }

        return dates;
    }

    // 6. 年份導覽跳轉
    function scrollToYear(year) {
        let target = document.querySelector(`[data-year="${year}"]`);

        while (!target && currentPage * PAGE_SIZE < filteredUpdates.length) {
            renderNextPage();
            target = document.querySelector(`[data-year="${year}"]`);
        }

        if (target) {
            target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }

    function escapeRegExp(string) {
        return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
});