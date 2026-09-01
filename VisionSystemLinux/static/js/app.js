// Sidebar Toggle
const sidebar = document.getElementById('sidebar');
const sidebarToggle = document.getElementById('sidebarToggle');
sidebarToggle.addEventListener('click', () => {

    if (window.innerWidth <= 768) {
        sidebar.classList.toggle('active');
    } else {
        sidebar.classList.toggle('collapsed');
    }

});

// Theme Toggle (Dark/Light Mode)
const themeToggle = document.getElementById('themeToggle');
const marsToggle = document.getElementById('marsToggle');
const htmlDoc = document.documentElement;
const marsBtnStatus = document.querySelector('.mars-btn-status');
const MARS_VARIANTS = ['dust', 'hud', 'storm', 'dawn'];
const MARS_AUTO_CYCLE_MS = 10000;

// Load saved theme
const savedTheme = localStorage.getItem('theme') || 'light';
htmlDoc.setAttribute('data-theme', savedTheme);
const marsMode = localStorage.getItem('marsMode');
const savedMarsVariant = localStorage.getItem('marsVariant') || 'dust';
const savedMarsAutoCycle = localStorage.getItem('marsAutoCycle') === 'enabled';
let marsAutoCycleEnabled = savedMarsAutoCycle;
let marsAutoCycleInterval = null;

function applyMarsVariant(variant) {
    const selected = MARS_VARIANTS.includes(variant) ? variant : 'dust';
    document.body.classList.remove('mars-variant-dust', 'mars-variant-hud', 'mars-variant-storm', 'mars-variant-dawn');
    document.body.classList.add(`mars-variant-${selected}`);
    localStorage.setItem('marsVariant', selected);
}

function getNextMarsVariant(current) {
    const currentIndex = MARS_VARIANTS.indexOf(current);
    const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % MARS_VARIANTS.length : 0;
    return MARS_VARIANTS[nextIndex];
}

function stopMarsAutoCycle() {
    if (marsAutoCycleInterval) {
        clearInterval(marsAutoCycleInterval);
        marsAutoCycleInterval = null;
    }
}

function startMarsAutoCycle() {
    stopMarsAutoCycle();
    marsAutoCycleInterval = setInterval(() => {
        const current = localStorage.getItem('marsVariant') || 'dust';
        const next = getNextMarsVariant(current);
        applyMarsVariant(next);

        const marsVariantSelect = document.getElementById('marsVariantSelect');
        if (marsVariantSelect) marsVariantSelect.value = next;
    }, MARS_AUTO_CYCLE_MS);
}

function setMarsAutoCycle(enabled) {
    marsAutoCycleEnabled = enabled;
    localStorage.setItem('marsAutoCycle', enabled ? 'enabled' : 'disabled');

    if (enabled) {
        startMarsAutoCycle();
    } else {
        stopMarsAutoCycle();
    }

    const marsAutoCycleToggle = document.getElementById('marsAutoCycleToggle');
    if (marsAutoCycleToggle) {
        marsAutoCycleToggle.textContent = enabled ? 'Auto Cycle ON' : 'Auto Cycle OFF';
        marsAutoCycleToggle.classList.toggle('primary', enabled);
    }
}

if (marsMode === 'enabled') {
    document.body.classList.add('mars-mode');
}

applyMarsVariant(savedMarsVariant);
if (marsAutoCycleEnabled) {
    startMarsAutoCycle();
}

function updateMarsButtonState() {
    if (!marsBtnStatus) return;
    marsBtnStatus.textContent = document.body.classList.contains('mars-mode') ? 'ACTIVE' : 'STANDBY';
}

updateMarsButtonState();
themeToggle.addEventListener('click', () => {
    const current = htmlDoc.getAttribute('data-theme');
    const next = current === 'light' ? 'dark' : 'light';
    htmlDoc.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
    // Optionally change icon based on mode
});

marsToggle.addEventListener('click', () => {

    appBody.classList.toggle('mars-mode');

    if (appBody.classList.contains('mars-mode')) {
        localStorage.setItem('marsMode', 'enabled');
        showToast("Mars Mode Activated", "healthy");
    } else {
        localStorage.removeItem('marsMode');
        showToast("Mars Mode Disabled", "healthy");
    }

    updateMarsButtonState();

});
// Toasts logic reacting to state changes
const mainAppBody = document.getElementById('appBody');
const toastContainer = document.getElementById('toast-container');

function showToast(message, type) {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
                <svg viewBox="0 0 24 24" width="24" height="24">
                    ${type === 'danger' ? '<path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>' : '<path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>'}
                </svg>
                <span>${message}</span>
            `;
    toastContainer.appendChild(toast);
    setTimeout(() => {
        toast.classList.add('hide');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// We observe appBody class changes to trigger toasts independently from the old JS
const stateObserver = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
        if (mutation.attributeName === "class") {
            const currentClass = mainAppBody.className;
            if (currentClass.includes('state-danger')) {
                if (!mainAppBody.dataset.alertCooldown) {
                    showToast("¡Peligro detectado en la planta!", "danger");
                    mainAppBody.dataset.alertCooldown = "true";
                    setTimeout(() => { mainAppBody.dataset.alertCooldown = ""; }, 5000); // 5 sec cooldown
                }
            } else if (currentClass.includes('state-healthy')) {
                if (mainAppBody.dataset.wasDanger === "true") {
                    showToast("Estado recuperado y seguro.", "healthy");
                    mainAppBody.dataset.wasDanger = "false";
                }
            }
            if (currentClass.includes('state-danger')) {
                mainAppBody.dataset.wasDanger = "true";
            }
        }
    });
});
stateObserver.observe(mainAppBody, { attributes: true });

const appBody = document.getElementById("appBody");
const resultText = document.getElementById("resultText");
const confidenceText = document.getElementById("confidenceText");
const confidenceBar = document.getElementById("confidenceBar");
const statusIcon = document.getElementById("statusIcon");
const historyList = document.getElementById("historyList");
const statHealth = document.getElementById("statHealth");
const statAlerts = document.getElementById("statAlerts");

const SVGs = {
    loading: '<svg viewBox="0 0 24 24" style="animation: spin 2s linear infinite;"><path d="M12 4V2A10 10 0 0 0 2 12h2a8 8 0 0 1 8-8z"/></svg>',
    healthy: '<svg viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>',
    danger: '<svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>'
};

let lastResult = "";
let alertCount = 0;
let healthyCount = 0;
let neutralCount = 0; // For Chart.js
let totalCount = 0;

const missionThreatProfiles = {
    low: { label: 'LOW', gauge: 24, detail: 'Nominal crop behavior detected' },
    medium: { label: 'MEDIUM', gauge: 56, detail: 'Pattern drift under review' },
    high: { label: 'HIGH', gauge: 88, detail: 'Critical anomaly escalation active' }
};

function setMissionThreatLevel(level) {
    const profile = missionThreatProfiles[level] || missionThreatProfiles.low;
    document.body.classList.remove('mission-threat-low', 'mission-threat-medium', 'mission-threat-high');
    document.body.classList.add(`mission-threat-${level}`);

    const levelEl = document.getElementById('missionThreatLevel');
    const gaugeEl = document.getElementById('missionThreatGauge');
    const detailEl = document.getElementById('missionThreatDetail');

    if (levelEl) levelEl.textContent = profile.label;
    if (gaugeEl) gaugeEl.style.width = `${profile.gauge}%`;
    if (detailEl) detailEl.textContent = profile.detail;
}

setMissionThreatLevel('low');

function pushMissionHybridEvent(kind, text) {
    const missionTimeline = document.getElementById('missionTimeline');
    if (!missionTimeline) return;

    const li = document.createElement('li');
    const tagMap = { real: 'LIVE', danger: 'ALRT', healthy: 'SAFE', neutral: 'SCAN' };
    const tag = tagMap[kind] || 'LIVE';
    const now = new Date();
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    li.innerHTML = `<span>${tag}-${mm}:${ss}</span><strong>${text}</strong>`;
    missionTimeline.prepend(li);

    while (missionTimeline.children.length > 10) {
        missionTimeline.lastElementChild.remove();
    }
}

function addHistory(label, conf, isDanger) {
    if (totalCount === 0) {
        historyList.innerHTML = "";
        const fullHistoryList = document.getElementById("fullHistoryList");
        if (fullHistoryList) fullHistoryList.innerHTML = "";
    }
    const li = document.createElement("li");
    li.className = `history-item ${isDanger ? 'danger' : 'healthy'}`;
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    li.innerHTML = `
                <span class="history-time">${time}</span>
                <span class="history-label">${label}</span>
                <span class="history-conf">${conf}%</span>
            `;
    historyList.prepend(li);
    if (historyList.children.length > 50) historyList.lastChild.remove();

    const fullHistoryList = document.getElementById("fullHistoryList");
    if (fullHistoryList) {
        const liClone = li.cloneNode(true);
        fullHistoryList.prepend(liClone);
        if (fullHistoryList.children.length > 200) fullHistoryList.lastChild.remove();
    }
}

function updateResult() {
    fetch('/result')
        .then(response => response.json())
        .then(data => {
            const confVal = data.confidence || 0;
            resultText.innerText = data.label;

            const monitorResultText = document.getElementById("monitorResultText");
            if (monitorResultText) monitorResultText.innerText = data.label;

            confidenceText.innerText = `${confVal}%`;
            confidenceBar.style.width = `${confVal}%`;

            const monitorConfBar = document.getElementById("monitorConfBar");
            if (monitorConfBar) {
                monitorConfBar.style.width = `${confVal}%`;
                monitorConfBar.style.background = data.color === 'red' ? 'var(--danger)' : (data.color === 'lime' ? 'var(--healthy)' : 'var(--primary)');
            }

            const isDanger = data.color === 'red' || data.label.toLowerCase().includes('bacteria');
            const isHealthy = data.color === 'lime' || data.label.toLowerCase().includes('saludable');

            const isInitializing = data.label === "Inicializando...";
            const isWaiting = data.label === "Waiting...";

            if (isHealthy) {

                appBody.classList.remove(
                    'state-loading',
                    'state-danger'
                );

                appBody.classList.add('state-healthy');

                statusIcon.innerHTML = SVGs.healthy;
                healthyCount++;
                setMissionThreatLevel('low');

            }
            else if (isDanger) {

                appBody.classList.remove(
                    'state-loading',
                    'state-healthy'
                );

                appBody.classList.add('state-danger');

                statusIcon.innerHTML = SVGs.danger;
                alertCount++;
                setMissionThreatLevel('high');

            }
            else {

                appBody.classList.remove(
                    'state-healthy',
                    'state-danger'
                );

                appBody.classList.add('state-loading');

                statusIcon.innerHTML = SVGs.loading;
                setMissionThreatLevel('medium');

                if (!isInitializing && !isWaiting) {
                    neutralCount++;
                }
            }

            if (data.label !== lastResult && !isInitializing && !isWaiting) {
                addHistory(data.label, confVal, isDanger);
                const eventKind = isDanger ? 'danger' : (isHealthy ? 'healthy' : 'neutral');
                pushMissionHybridEvent(eventKind, `Detection update: ${data.label} (${confVal}%)`);
                lastResult = data.label;
            }

            if (!isInitializing && !isWaiting) totalCount++;

            // Update Charts seamlessly in background
            if (typeof updateCharts === 'function' && !isInitializing && !isWaiting) {
                const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                updateCharts(timeLabel, confVal);
            }

            if (totalCount > 0) {
                statAlerts.innerText = alertCount;
                const fullStatAlerts = document.getElementById("fullStatAlerts");
                if (fullStatAlerts) fullStatAlerts.innerText = alertCount;

                const healthPercent = Math.round((healthyCount / totalCount) * 100);
                statHealth.innerText = `${healthPercent}%`;
                statHealth.className = `stat-val ${healthPercent > 80 ? 'good' : 'warn'}`;

                const fullStatHealth = document.getElementById("fullStatHealth");
                if (fullStatHealth) {
                    fullStatHealth.innerText = `${healthPercent}%`;
                    fullStatHealth.className = `stat-val ${healthPercent > 80 ? 'good' : 'warn'}`;
                }

                const fullStatTotal = document.getElementById("fullStatTotal");
                if (fullStatTotal) fullStatTotal.innerText = totalCount;

                const trendHealthy = document.getElementById("trendHealthy");
                const trendDanger = document.getElementById("trendDanger");
                if (trendHealthy && trendDanger) {
                    trendHealthy.style.width = `${healthPercent}%`;
                    trendDanger.style.width = `${100 - healthPercent}%`;
                }
            }
        })
        .catch(err => console.error(err));
}

window.aiUpdateInterval = setInterval(updateResult, 1000);

// Simple FPS simulation based on update interval
setInterval(() => {
    const baseFps = 28 + Math.floor(Math.random() * 5);
    document.getElementById("simFps").innerText = `~${baseFps} FPS`;
    const monitorFps = document.getElementById("monitorFps");
    if (monitorFps) monitorFps.innerText = `${baseFps} FPS`;
}, 2000);

// ==========================
// CARGAR CÁMARAS
// ==========================
function loadCameras() {
    fetch('/cameras')
        .then(res => res.json())
        .then(cams => {
            const select = document.getElementById("cameraSelect");

            if (!select) return;

            select.innerHTML = "";

            cams.forEach(cam => {
                const option = document.createElement("option");
                option.value = cam.index;
                option.text = cam.name;
                select.appendChild(option);
            });
        })
        .catch(err => console.error("Error cargando cámaras:", err));
}

// ==========================
// CAMBIAR CÁMARA
// ==========================
document.addEventListener("DOMContentLoaded", () => {

    setTimeout(loadCameras, 500);

    const select = document.getElementById("cameraSelect");

    if (!select) return;

    select.addEventListener("change", (e) => {

        fetch(`/set_camera/${e.target.value}`)
            .then(res => res.json())
            .then(data => {
                if (data.status === "ok") {
                    const img = document.getElementById("videoStream");
                    if (img) img.src = "/video?" + new Date().getTime();
                } else {
                    console.error("No se pudo cambiar cámara");
                }
            })
            .catch(err => console.error(err));

    });

});

// ==========================
// CONTROL BUTTONS LOGIC
// ==========================
document.addEventListener("DOMContentLoaded", () => {
    const btnRefreshCam = document.getElementById("btnRefreshCam");
    const btnToggleAI = document.getElementById("btnToggleAI");
    const btnSnapshot = document.getElementById("btnSnapshot");
    const btnResetSystem = document.getElementById("btnResetSystem");

    let isAiPaused = false;

    // Helper to prevent rapid clicks
    let isProcessing = false;
    const withDebounce = (fn, delay = 1000) => {
        return (...args) => {
            if (isProcessing) return;
            isProcessing = true;
            fn(...args);
            setTimeout(() => isProcessing = false, delay);
        };
    };

    // 1. Refresh Camera
    if (btnRefreshCam) {
        btnRefreshCam.addEventListener("click", withDebounce(() => {
            if (typeof loadCameras === "function") {
                loadCameras();
                showToast("Cameras refreshed", "healthy");
            }
        }));
    }

    // 2. Toggle AI
    if (btnToggleAI) {
        btnToggleAI.addEventListener("click", withDebounce(() => {
            isAiPaused = !isAiPaused;
            const resultText = document.getElementById("resultText");

            if (isAiPaused) {
                if (window.aiUpdateInterval) {
                    clearInterval(window.aiUpdateInterval);
                }
                if (resultText) resultText.innerText = "AI Paused";
                btnToggleAI.classList.add("primary");
                showToast("AI state: Paused", "danger");
            } else {
                window.aiUpdateInterval = setInterval(updateResult, 500);
                if (resultText) resultText.innerText = "Waiting...";
                btnToggleAI.classList.remove("primary");
                showToast("AI state: Active", "healthy");
            }
        }));
    }

    // 3. Snapshot
    if (btnSnapshot) {
        btnSnapshot.addEventListener("click", withDebounce(() => {
            const videoImage = document.querySelector(".cam-container img");
            if (videoImage) {
                const canvas = document.createElement("canvas");
                canvas.width = videoImage.naturalWidth || videoImage.clientWidth || 1280;
                canvas.height = videoImage.naturalHeight || videoImage.clientHeight || 720;
                const ctx = canvas.getContext("2d");

                try {
                    ctx.drawImage(videoImage, 0, 0, canvas.width, canvas.height);

                    // Create download link
                    const link = document.createElement('a');
                    const timestamp = new Date().toISOString().replace(/[-:T]/g, "").split(".")[0];
                    link.download = `snapshot_${timestamp}.png`;
                    link.href = canvas.toDataURL('image/png');
                    link.click();

                    showToast("Snapshot saved", "healthy");
                } catch (e) {
                    console.error("Snapshot error:", e);
                    showToast("Error capturing snapshot", "danger");
                }
            } else {
                showToast("Error capturing snapshot", "danger");
            }
        }));
    }

    // 4. Reset System
    if (btnResetSystem) {
        btnResetSystem.addEventListener("click", withDebounce(() => {
            // Log history
            const historyList = document.getElementById("historyList");
            if (historyList) {
                historyList.innerHTML = '<li class="history-item"><span class="history-label" style="color:var(--text-muted)">Awaiting data...</span></li>';
            }

            // Counters
            alertCount = 0;
            healthyCount = 0;
            neutralCount = 0;
            totalCount = 0;
            lastResult = "";
            if (typeof resetCharts === 'function') resetCharts();

            // UI Stats
            const statAlerts = document.getElementById("statAlerts");
            if (statAlerts) statAlerts.innerText = "0";

            const statHealth = document.getElementById("statHealth");
            if (statHealth) {
                statHealth.innerText = "--%";
                statHealth.className = "stat-val";
            }

            // State
            document.body.classList.remove("state-healthy", "state-danger");
            document.body.classList.add("state-loading");
            setMissionThreatLevel('medium');
            const statusIcon = document.getElementById("statusIcon");
            if (statusIcon && typeof SVGs !== "undefined") {
                statusIcon.innerHTML = SVGs.loading;
            }
            const resTxt = document.getElementById("resultText");
            if (resTxt) resTxt.innerText = isAiPaused ? "AI Paused" : "Waiting...";
            const confTxt = document.getElementById("confidenceText");
            if (confTxt) confTxt.innerText = "0%";
            const confBar = document.getElementById("confidenceBar");
            if (confBar) confBar.style.width = "0%";

            const monitorResultText = document.getElementById("monitorResultText");
            if (monitorResultText) monitorResultText.innerText = isAiPaused ? "AI Paused" : "Waiting...";
            const monitorConfBar = document.getElementById("monitorConfBar");
            if (monitorConfBar) monitorConfBar.style.width = "0%";

            const fullStatAlerts = document.getElementById("fullStatAlerts");
            if (fullStatAlerts) fullStatAlerts.innerText = "0";
            const fullStatTotal = document.getElementById("fullStatTotal");
            if (fullStatTotal) fullStatTotal.innerText = "0";
            const fullStatHealth = document.getElementById("fullStatHealth");
            if (fullStatHealth) {
                fullStatHealth.innerText = "--%";
                fullStatHealth.className = "stat-val good";
            }

            showToast("System reset", "healthy");
        }));
    }
});

document.addEventListener("DOMContentLoaded", () => {
    const navItems = document.querySelectorAll(".sidebar-nav .nav-item");
    const views = document.querySelectorAll(".view-section");
    const videoStream = document.getElementById("videoStream");
    const dashboardCamContainer = document.querySelector("#view-dashboard .cam-container");
    const monitorCamContainer = document.getElementById("monitorCamContainer");

    navItems.forEach((navItem) => {
        navItem.addEventListener("click", (e) => {
            e.preventDefault();
            const targetId = navItem.dataset.target;
            if (!targetId) return;

            // Update active nav class
            navItems.forEach(item => item.classList.remove("active"));
            navItem.classList.add("active");

            // Hide all views
            views.forEach(v => {
                v.classList.remove("active-view");
            });

            // Show target view
            const targetView = document.getElementById(targetId);
            if (targetView) targetView.classList.add("active-view");

            // Manage Video Stream element location to prevent duplicate requests
            if (targetId === "view-dashboard" && dashboardCamContainer && videoStream) {
                // avoid reparenting if already parent
                if (videoStream.parentElement !== dashboardCamContainer) {
                    dashboardCamContainer.appendChild(videoStream);
                }
            } else if (targetId === "view-monitor" && monitorCamContainer && videoStream) {
                if (videoStream.parentElement !== monitorCamContainer) {
                    monitorCamContainer.appendChild(videoStream);
                }
            }

            // Close sidebar on mobile
            if (window.innerWidth <= 768 && document.getElementById("sidebar")) {
                document.getElementById("sidebar").classList.remove("active");
            }
        });
    });

    // Rebind Settings View Buttons
    const settingsThemeToggle = document.getElementById("settingsThemeToggle");
    if (settingsThemeToggle) {
        settingsThemeToggle.addEventListener("click", () => {
            document.getElementById("themeToggle").click();
        });
    }

    const settingsAiToggle = document.getElementById("settingsAiToggle");
    if (settingsAiToggle) {
        settingsAiToggle.addEventListener("click", () => {
            const btnToggleAI = document.getElementById("btnToggleAI");
            if (btnToggleAI) btnToggleAI.click();

            setTimeout(() => {
                const resTxt = document.getElementById("resultText");
                if (resTxt && resTxt.innerText === "AI Paused") {
                    settingsAiToggle.classList.remove("primary");
                    settingsAiToggle.innerText = "AI is PAUSED";
                } else {
                    settingsAiToggle.classList.add("primary");
                    settingsAiToggle.innerText = "AI is ON";
                }
            }, 50);
        });
    }

    const marsVariantSelect = document.getElementById("marsVariantSelect");
    if (marsVariantSelect) {
        marsVariantSelect.value = MARS_VARIANTS.includes(savedMarsVariant) ? savedMarsVariant : 'dust';
        marsVariantSelect.addEventListener("change", (e) => {
            applyMarsVariant(e.target.value);
            const profileName = e.target.value === 'hud'
                ? 'Mission HUD'
                : (e.target.value === 'storm' ? 'Red Storm' : (e.target.value === 'dawn' ? 'Solar Dawn' : 'Mars Dust'));
            showToast(`Mars profile: ${profileName}`, "healthy");
        });
    }

    const marsAutoCycleToggle = document.getElementById("marsAutoCycleToggle");
    if (marsAutoCycleToggle) {
        setMarsAutoCycle(marsAutoCycleEnabled);
        marsAutoCycleToggle.addEventListener("click", () => {
            setMarsAutoCycle(!marsAutoCycleEnabled);
            showToast(`Mars auto cycle ${marsAutoCycleEnabled ? 'enabled' : 'disabled'}`, "healthy");
        });
    }

    const confThreshold = document.getElementById("confThreshold");
    const confValDisplay = document.getElementById("confValDisplay");
    if (confThreshold && confValDisplay) {
        confThreshold.addEventListener("input", (e) => {
            confValDisplay.innerText = e.target.value + "%";
        });
    }

    const btnClearHistory = document.getElementById("btnClearHistory");
    if (btnClearHistory) {
        btnClearHistory.addEventListener("click", () => {
            const fullHistoryList = document.getElementById("fullHistoryList");
            if (fullHistoryList) {
                fullHistoryList.innerHTML = '<li class="history-item"><span class="history-label" style="color:var(--text-muted)">Awaiting data...</span></li>';
            }
            const historyList = document.getElementById("historyList");
            if (historyList) {
                historyList.innerHTML = '<li class="history-item"><span class="history-label" style="color:var(--text-muted)">Awaiting data...</span></li>';
            }
            if (typeof showToast === "function") showToast("History cleared", "healthy");
        });
    }
});

// Sync monitor dropdown
document.addEventListener("DOMContentLoaded", () => {
    const dashboardSelect = document.getElementById("cameraSelect");
    const monitorSelect = document.getElementById("monitorCameraSelect");
    if (dashboardSelect && monitorSelect) {
        const syncSelects = () => {
            monitorSelect.innerHTML = dashboardSelect.innerHTML;
            monitorSelect.value = dashboardSelect.value;
        };

        dashboardSelect.addEventListener("change", (e) => {
            monitorSelect.value = e.target.value;
        });
        monitorSelect.addEventListener("change", (e) => {
            dashboardSelect.value = e.target.value;
            dashboardSelect.dispatchEvent(new Event("change"));
        });

        const observer = new MutationObserver(syncSelects);
        observer.observe(dashboardSelect, { childList: true });
    }
});

// ==========================
// CHARTS INTEGRATION (Real-time Analytics)
// ==========================
let trendChart, classPieChart, activityBarChart;

const chartData = {
    labels: [],
    confidences: [],
    maxPoints: 50
};

document.addEventListener("DOMContentLoaded", () => {
    // Chart text/grid color respecting current theme variables
    const getThemeColor = (varName, fallback) => {
        const val = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
        return val ? val : fallback;
    };

    // Neutral gray that looks good on light and dark mode
    const textColor = '#888';

    // 1. Trend Line Chart
    const ctxTrend = document.getElementById('trendChart');
    if (ctxTrend) {
        trendChart = new Chart(ctxTrend, {
            type: 'line',
            data: {
                labels: chartData.labels,
                datasets: [{
                    label: 'Confidence (%)',
                    data: chartData.confidences,
                    borderColor: '#2196F3',
                    backgroundColor: 'rgba(33, 150, 243, 0.1)',
                    borderWidth: 2,
                    tension: 0.3,
                    fill: true,
                    pointRadius: 2,
                    pointBackgroundColor: '#2196F3'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 0 }, // critical for smooth real-time updates
                scales: {
                    x: { ticks: { color: textColor }, grid: { color: 'rgba(136, 136, 136, 0.1)' } },
                    y: { min: 0, max: 100, ticks: { color: textColor }, grid: { color: 'rgba(136, 136, 136, 0.1)' } }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: { mode: 'index', intersect: false }
                }
            }
        });
    }

    // 2. Class Pie Chart
    const ctxPie = document.getElementById('classPieChart');
    if (ctxPie) {
        classPieChart = new Chart(ctxPie, {
            type: 'doughnut',
            data: {
                labels: ['Healthy', 'Disease', 'Neutral'],
                datasets: [{
                    data: [0, 0, 0],
                    backgroundColor: ['#4CAF50', '#F44336', '#9E9E9E'],
                    borderWidth: 1,
                    borderColor: 'transparent'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '70%',
                plugins: {
                    legend: { position: 'bottom', labels: { color: textColor } }
                }
            }
        });
    }

    // 3. Activity Bar Chart
    const ctxBar = document.getElementById('activityBarChart');
    if (ctxBar) {
        activityBarChart = new Chart(ctxBar, {
            type: 'bar',
            data: {
                labels: ['Healthy', 'Disease', 'Neutral'],
                datasets: [{
                    label: 'Detections',
                    data: [0, 0, 0],
                    backgroundColor: ['#4CAF50', '#F44336', '#9E9E9E'],
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: { ticks: { color: textColor }, grid: { display: false } },
                    y: { beginAtZero: true, ticks: { color: textColor }, grid: { color: 'rgba(136, 136, 136, 0.1)' } }
                },
                plugins: {
                    legend: { display: false }
                }
            }
        });
    }
});

function updateCharts(timeLabel, confLabel) {
    if (!trendChart || !classPieChart || !activityBarChart) return;

    // Line Chart
    chartData.labels.push(timeLabel);
    chartData.confidences.push(confLabel);
    if (chartData.labels.length > chartData.maxPoints) {
        chartData.labels.shift();
        chartData.confidences.shift();
    }
    trendChart.update();

    // Stats sync
    const distro = [healthyCount, alertCount, neutralCount];

    // Pie Chart
    classPieChart.data.datasets[0].data = distro;
    classPieChart.update();

    // Bar Chart
    activityBarChart.data.datasets[0].data = distro;
    activityBarChart.update();
}

function resetCharts() {
    chartData.labels = [];
    chartData.confidences = [];
    if (trendChart) trendChart.update();

    if (classPieChart) {
        classPieChart.data.datasets[0].data = [0, 0, 0];
        classPieChart.update();
    }
    if (activityBarChart) {
        activityBarChart.data.datasets[0].data = [0, 0, 0];
        activityBarChart.update();
    }
}

// Mission Control Overlay
(function setupMissionControl() {
    const missionToggle = document.getElementById('missionControlToggle');
    const missionOverlay = document.getElementById('missionOverlay');
    const missionClose = document.getElementById('missionOverlayClose');
    const missionBackdrop = document.getElementById('missionOverlayBackdrop');

    if (!missionToggle || !missionOverlay) return;

    const missionTime = document.getElementById('missionTime');
    const missionLatency = document.getElementById('missionLatency');
    const missionSignal = document.getElementById('missionSignal');
    const missionSignalMeter = document.getElementById('missionSignalMeter');
    const missionSystemHealth = document.getElementById('missionSystemHealth');
    const missionHealthMeter = document.getElementById('missionHealthMeter');
    const missionTimeline = document.getElementById('missionTimeline');
    const orbitalTarget = document.getElementById('orbitalTarget');

    let missionStartedAt = null;
    let missionInterval = null;
    let missionTick = 0;

    const timelineEvents = [
        'AI confidence map recalibrated',
        'Sector telemetry packet validated',
        'Camera feed checksum stable',
        'Edge AI inference cadence nominal',
        'Target analysis window updated',
        'Thermal drift compensation active',
        'Colony perimeter scan synchronized'
    ];

    const pad = (v) => String(v).padStart(2, '0');

    const pushTimelineEvent = (elapsed) => {
        if (!missionTimeline) return;
        const mm = pad(Math.floor((elapsed % 3600) / 60));
        const ss = pad(elapsed % 60);
        const eventText = timelineEvents[Math.floor(Math.random() * timelineEvents.length)];
        pushMissionHybridEvent('real', `T-${mm}:${ss} // ${eventText}`);
    };

    const updateMissionTelemetry = () => {
        if (!missionStartedAt) return;

        const elapsed = Math.floor((Date.now() - missionStartedAt) / 1000);
        const hrs = Math.floor(elapsed / 3600);
        const mins = Math.floor((elapsed % 3600) / 60);
        const secs = elapsed % 60;
        if (missionTime) missionTime.textContent = `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;

        const latency = 28 + Math.floor(Math.random() * 24);
        if (missionLatency) missionLatency.textContent = `${latency} ms`;

        const signal = 86 + Math.floor(Math.random() * 13);
        if (missionSignal) missionSignal.textContent = `${signal}%`;
        if (missionSignalMeter) missionSignalMeter.style.width = `${signal}%`;

        const health = (97 + Math.random() * 2.8).toFixed(1);
        if (missionSystemHealth) missionSystemHealth.textContent = `${health}%`;
        if (missionHealthMeter) missionHealthMeter.style.width = `${Math.min(100, Number(health))}%`;

        if (orbitalTarget) {
            const left = 35 + Math.random() * 38;
            const top = 28 + Math.random() * 44;
            orbitalTarget.style.left = `${left}%`;
            orbitalTarget.style.top = `${top}%`;
        }

        missionTick++;
        if (missionTick % 4 === 0) {
            pushTimelineEvent(elapsed);
        }
    };

    const openMission = () => {
        missionOverlay.classList.add('open');
        missionOverlay.setAttribute('aria-hidden', 'false');
        document.body.classList.add('mission-active');
        missionStartedAt = Date.now();
        missionTick = 0;
        updateMissionTelemetry();
        missionInterval = setInterval(updateMissionTelemetry, 1000);
    };

    const closeMission = () => {
        missionOverlay.classList.remove('open');
        missionOverlay.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('mission-active');
        if (missionInterval) {
            clearInterval(missionInterval);
            missionInterval = null;
        }
    };

    missionToggle.addEventListener('click', () => {
        if (missionOverlay.classList.contains('open')) {
            closeMission();
        } else {
            openMission();
        }
    });

    if (missionClose) missionClose.addEventListener('click', closeMission);
    if (missionBackdrop) missionBackdrop.addEventListener('click', closeMission);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && missionOverlay.classList.contains('open')) {
            closeMission();
        }
    });
})();

// Servo Control Overlay
(function setupServoControl() {
    const servoToggle = document.getElementById('servoControlToggle');
    const servoOverlay = document.getElementById('servoOverlay');
    const servoClose = document.getElementById('servoOverlayClose');
    const servoBackdrop = document.getElementById('servoOverlayBackdrop');

    if (!servoToggle || !servoOverlay) return;

    const servoButtons = document.querySelectorAll('[data-servo]');
    const servoPositionText = document.getElementById('servoPositionText');
    const servoResponseText = document.getElementById('servoResponseText');
    const servoLatencyText = document.getElementById('servoLatencyText');
    const servoOnlineTag = document.getElementById('servoOnlineTag');
    const servoBackendBadge = document.getElementById('servoBackendBadge');

    let telemetryInterval = null;
    let requestInFlight = false;

    const setTelemetryTick = () => {
        const latency = 12 + Math.floor(Math.random() * 18);
        if (servoLatencyText) servoLatencyText.textContent = `${latency} ms`;
    };

    const paintServoStatus = (position, okStatus = true) => {
        if (!position) return;
        if (servoPositionText) {
            servoPositionText.textContent = `X:${position.x} / Y:${position.y}`;
        }

        const online = Boolean(position.online);
        if (servoOnlineTag) {
            servoOnlineTag.textContent = online ? 'STEPPER ONLINE' : 'STEPPER SIMULATION';
        }
        if (servoBackendBadge) {
            servoBackendBadge.textContent = online
                ? `STEPPER ONLINE (${position.backend.toUpperCase()})`
                : 'STEPPER SIMULATION';
        }

        if (servoResponseText) {
            servoResponseText.textContent = okStatus ? 'NOMINAL' : 'RECOVERING';
        }
    };

    const fetchServoStatus = () => {
        fetch('/servo/status')
            .then((response) => response.json())
            .then((data) => {
                if (data.position) paintServoStatus(data.position, data.status === 'ok');
            })
            .catch(() => {
                if (servoResponseText) servoResponseText.textContent = 'LINK DEGRADED';
            });
    };

    const openServo = () => {
        servoOverlay.classList.add('open');
        servoOverlay.setAttribute('aria-hidden', 'false');
        document.body.classList.add('servo-active');
        fetchServoStatus();
        setTelemetryTick();
        telemetryInterval = setInterval(() => {
            setTelemetryTick();
            fetchServoStatus();
        }, 2500);
    };

    const closeServo = () => {
        servoOverlay.classList.remove('open');
        servoOverlay.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('servo-active');
        if (telemetryInterval) {
            clearInterval(telemetryInterval);
            telemetryInterval = null;
        }
    };

    const moveServo = (direction, button) => {
        if (requestInFlight) return;
        requestInFlight = true;
        button.classList.add('servo-btn-active');

        const started = performance.now();
        fetch(`/servo/${direction}`)
            .then((response) => response.json())
            .then((data) => {
                const elapsed = Math.max(1, Math.round(performance.now() - started));
                if (servoLatencyText) servoLatencyText.textContent = `${elapsed} ms`;
                if (data.position) paintServoStatus(data.position, data.status === 'ok');
                if (data.status !== 'ok' && servoResponseText) {
                    servoResponseText.textContent = 'COMMAND RETRY';
                }
            })
            .catch(() => {
                if (servoResponseText) servoResponseText.textContent = 'CONTROL ERROR';
            })
            .finally(() => {
                requestInFlight = false;
                setTimeout(() => button.classList.remove('servo-btn-active'), 180);
            });
    };

    servoToggle.addEventListener('click', (e) => {
        e.preventDefault();
        if (servoOverlay.classList.contains('open')) {
            closeServo();
        } else {
            openServo();
        }
    });

    servoButtons.forEach((button) => {
        button.addEventListener('click', () => {
            const direction = button.dataset.servo;
            if (!direction) return;
            moveServo(direction, button);
        });
    });

    if (servoClose) servoClose.addEventListener('click', closeServo);
    if (servoBackdrop) servoBackdrop.addEventListener('click', closeServo);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && servoOverlay.classList.contains('open')) {
            closeServo();
        }
    });
})();

// SG90 Control Overlay
(function setupSg90Control() {
    const sg90Toggle = document.getElementById('sg90ControlToggle');
    const sg90Overlay = document.getElementById('sg90Overlay');
    const sg90Close = document.getElementById('sg90OverlayClose');
    const sg90Backdrop = document.getElementById('sg90OverlayBackdrop');

    if (!sg90Toggle || !sg90Overlay) return;

    const sg90Buttons = document.querySelectorAll('[data-sg90]');
    const sg90PositionText = document.getElementById('sg90PositionText');
    const sg90ResponseText = document.getElementById('sg90ResponseText');
    const sg90LatencyText = document.getElementById('sg90LatencyText');
    const sg90OnlineTag = document.getElementById('sg90OnlineTag');
    const sg90BackendBadge = document.getElementById('sg90BackendBadge');

    let telemetryInterval = null;
    let requestInFlight = false;

    const setTelemetryTick = () => {
        const latency = 10 + Math.floor(Math.random() * 16);
        if (sg90LatencyText) sg90LatencyText.textContent = `${latency} ms`;
    };

    const paintStatus = (position, okStatus = true) => {
        if (!position) return;
        if (sg90PositionText) sg90PositionText.textContent = `A:${position.x}`;

        const online = Boolean(position.online);
        if (sg90OnlineTag) {
            sg90OnlineTag.textContent = online ? 'SG90 ONLINE' : 'SG90 SIMULATION';
        }
        if (sg90BackendBadge) {
            sg90BackendBadge.textContent = online
                ? `SG90 ONLINE (${position.backend.toUpperCase()})`
                : 'SG90 SIMULATION';
        }

        if (sg90ResponseText) {
            sg90ResponseText.textContent = okStatus ? 'NOMINAL' : 'RECOVERING';
        }
    };

    const fetchStatus = () => {
        fetch('/sg90/status')
            .then((response) => response.json())
            .then((data) => {
                if (data.position) paintStatus(data.position, data.status === 'ok');
            })
            .catch(() => {
                if (sg90ResponseText) sg90ResponseText.textContent = 'LINK DEGRADED';
            });
    };

    const openPanel = () => {
        sg90Overlay.classList.add('open');
        sg90Overlay.setAttribute('aria-hidden', 'false');
        document.body.classList.add('servo-active');
        fetchStatus();
        setTelemetryTick();
        telemetryInterval = setInterval(() => {
            setTelemetryTick();
            fetchStatus();
        }, 2400);
    };

    const closePanel = () => {
        sg90Overlay.classList.remove('open');
        sg90Overlay.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('servo-active');
        if (telemetryInterval) {
            clearInterval(telemetryInterval);
            telemetryInterval = null;
        }
    };

    const move = (direction, button) => {
        if (requestInFlight) return;
        requestInFlight = true;
        button.classList.add('servo-btn-active');

        const started = performance.now();
        fetch(`/sg90/${direction}`)
            .then((response) => response.json())
            .then((data) => {
                const elapsed = Math.max(1, Math.round(performance.now() - started));
                if (sg90LatencyText) sg90LatencyText.textContent = `${elapsed} ms`;
                if (data.position) paintStatus(data.position, data.status === 'ok');
                if (data.status !== 'ok' && sg90ResponseText) {
                    sg90ResponseText.textContent = 'COMMAND RETRY';
                }
            })
            .catch(() => {
                if (sg90ResponseText) sg90ResponseText.textContent = 'CONTROL ERROR';
            })
            .finally(() => {
                requestInFlight = false;
                setTimeout(() => button.classList.remove('servo-btn-active'), 180);
            });
    };

    sg90Toggle.addEventListener('click', (e) => {
        e.preventDefault();
        if (sg90Overlay.classList.contains('open')) {
            closePanel();
        } else {
            openPanel();
        }
    });

    sg90Buttons.forEach((button) => {
        button.addEventListener('click', () => {
            const direction = button.dataset.sg90;
            if (!direction) return;
            move(direction, button);
        });
    });

    if (sg90Close) sg90Close.addEventListener('click', closePanel);
    if (sg90Backdrop) sg90Backdrop.addEventListener('click', closePanel);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && sg90Overlay.classList.contains('open')) {
            closePanel();
        }
    });
})();
