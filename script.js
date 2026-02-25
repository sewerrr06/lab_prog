const VARIANT_ID = 7;
const THEME_STORAGE_KEY = "themePreference";
const SYSTEM_INFO_STORAGE_KEY = "systemInfo";
const MODAL_SHOWN_KEY = "feedbackModalShown";

const commentsList = document.getElementById("comments-list");
const storageInfoList = document.getElementById("storage-info");
const themeToggle = document.getElementById("theme-toggle");
const feedbackModal = document.getElementById("feedback-modal");
const closeFeedbackModalButton = document.getElementById("close-feedback-modal");

function getAutoThemeByTime() {
    const hour = new Date().getHours();
    return hour >= 7 && hour < 21 ? "day" : "night";
}

function applyTheme(theme, { animate = false } = {}) {
    const setTheme = () => {
        document.documentElement.setAttribute("data-theme", theme);
    };

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate || reduceMotion) {
        setTheme();
        themeToggle.checked = theme === "day";
        return;
    }

    if (typeof document.startViewTransition === "function") {
        document.startViewTransition(() => {
            setTheme();
        });
    } else {
        document.body.classList.add("theme-transitioning");
        requestAnimationFrame(() => {
            setTheme();
        });

        setTimeout(() => {
            document.body.classList.remove("theme-transitioning");
        }, 420);
    }

    themeToggle.checked = theme === "day";
}

function setupTheme() {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    const initialTheme = savedTheme === "day" || savedTheme === "night"
        ? savedTheme
        : getAutoThemeByTime();

    applyTheme(initialTheme);

    themeToggle.addEventListener("change", () => {
        const selectedTheme = themeToggle.checked ? "day" : "night";
        localStorage.setItem(THEME_STORAGE_KEY, selectedTheme);
        applyTheme(selectedTheme, { animate: true });
        renderLocalStorageInfo();
    });

    setInterval(() => {
        const userTheme = localStorage.getItem(THEME_STORAGE_KEY);
        if (!userTheme) {
            applyTheme(getAutoThemeByTime(), { animate: true });
        }
    }, 60000);
}

function collectSystemInfo() {
    return {
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        appName: navigator.appName,
        appVersion: navigator.appVersion,
        vendor: navigator.vendor,
        language: navigator.language,
        languages: navigator.languages,
        cookieEnabled: navigator.cookieEnabled,
        onLine: navigator.onLine,
        hardwareConcurrency: navigator.hardwareConcurrency ?? "Невідомо",
        deviceMemory: navigator.deviceMemory ?? "Невідомо",
        maxTouchPoints: navigator.maxTouchPoints,
        doNotTrack: navigator.doNotTrack,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        screen: {
            width: screen.width,
            height: screen.height,
            availWidth: screen.availWidth,
            availHeight: screen.availHeight,
            colorDepth: screen.colorDepth,
            pixelDepth: screen.pixelDepth
        },
        page: {
            url: location.href,
            hostname: location.hostname,
            protocol: location.protocol
        }
    };
}

function saveSystemInfoToLocalStorage() {
    const systemInfo = collectSystemInfo();
    localStorage.setItem(SYSTEM_INFO_STORAGE_KEY, JSON.stringify(systemInfo, null, 2));
}

function toPrettyValue(value) {
    if (value === null || value === undefined) {
        return "null";
    }

    try {
        const parsed = JSON.parse(value);
        if (typeof parsed === "object") {
            return JSON.stringify(parsed, null, 2);
        }
    } catch {
        return String(value);
    }

    return String(value);
}

function renderLocalStorageInfo() {
    storageInfoList.innerHTML = "";

    if (localStorage.length === 0) {
        const emptyItem = document.createElement("li");
        emptyItem.textContent = "localStorage порожній";
        storageInfoList.appendChild(emptyItem);
        return;
    }

    for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        const value = localStorage.getItem(key);

        const item = document.createElement("li");
        const keyTitle = document.createElement("strong");
        keyTitle.textContent = key;

        const valueBlock = document.createElement("pre");
        valueBlock.textContent = toPrettyValue(value);

        item.appendChild(keyTitle);
        item.appendChild(valueBlock);
        storageInfoList.appendChild(item);
    }
}

async function loadComments() {
    commentsList.innerHTML = "<li>Завантаження коментарів...</li>";

    try {
        const response = await fetch(`https://jsonplaceholder.typicode.com/posts/${VARIANT_ID}/comments`);
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const comments = await response.json();
        commentsList.innerHTML = "";

        comments.forEach((comment) => {
            const item = document.createElement("li");
            const author = document.createElement("strong");
            author.textContent = `${comment.name} (${comment.email})`;

            const text = document.createElement("p");
            text.textContent = comment.body;

            item.appendChild(author);
            item.appendChild(text);
            commentsList.appendChild(item);
        });
    } catch {
        commentsList.innerHTML = "<li>Не вдалося завантажити коментарі.</li>";
    }
}

function showFeedbackModal() {
    feedbackModal.classList.remove("hidden");
    feedbackModal.setAttribute("aria-hidden", "false");
}

function hideFeedbackModal() {
    feedbackModal.classList.add("hidden");
    feedbackModal.setAttribute("aria-hidden", "true");
}

function setupFeedbackModal() {
    closeFeedbackModalButton.addEventListener("click", hideFeedbackModal);

    feedbackModal.addEventListener("click", (event) => {
        if (event.target === feedbackModal) {
            hideFeedbackModal();
        }
    });

    if (!sessionStorage.getItem(MODAL_SHOWN_KEY)) {
        setTimeout(() => {
            showFeedbackModal();
            sessionStorage.setItem(MODAL_SHOWN_KEY, "true");
        }, 60000);
    }
}

function init() {
    setupTheme();
    saveSystemInfoToLocalStorage();
    renderLocalStorageInfo();
    loadComments();
    setupFeedbackModal();
}

init();
