const DB_NAME = 'lolbeans-bean-clicker';
const STORE = 'progress';
const SAVE_KEY = 'current';

const $ = (selector) => document.querySelector(selector);

const coinButton = $('#bean-coin');
const coinCount = $('#bean-coin-count');
const allTimeCount = $('#bean-all-time-count');
const panel = coinButton.closest('.sub-screen-panel');
const rain = $('#bean-rain');
const travelersBox = $('#bean-travelers');
const fastRewardButton = $('#bean-fast-click-reward');
const perSecondText = $('#bean-coins-per-second');
const perClickText = $('#bean-coins-per-click');
const saveStatus = $('#bean-save-status');
const offlineText = $('#bean-offline-earnings');
const resetButton = $('#bean-reset-progress');
const clickerView = $('#bean-clicker-view');
const workersView = $('#bean-workers-view');
const bikerView = $('#bean-biker-view');
const editorsView = $('#bean-editors-view');
const workerTabs = [...document.querySelectorAll('.bean-view-tab')];
const workersCoinCount = $('#bean-workers-coin-count');
const workersTotalCount = $('#bean-workers-total-count');
const workersEarnedCount = $('#bean-workers-earned-count');
const workersEarnedPercent = $('#bean-workers-earned-percent');
const editorsCoinCount = $('#bean-editors-coin-count');
const editorsEarnedCount = $('#bean-editors-earned-count');
const editorsEarnedPercent = $('#bean-editors-earned-percent');
const bounceArena = $('#bean-bounce-arena');
const bounceCanvas = $('#bean-bounce-canvas');
const bounceContext = bounceCanvas.getContext('2d');
const bounceWorkerButtons = [...document.querySelectorAll('[data-worker-type]')];
const bounceBulkPurchaseButtons = [...document.querySelectorAll('.bean-bounce-buy-quantity button')];
const mergeButton = $('#bean-worker-merge');
const mergeAllButton = $('#bean-worker-merge-all');
const bikerRiskButton = $('#bean-biker-click');
const bikerCooldownText = $('#bean-biker-cooldown');
const bikerResultText = $('#bean-biker-result');
const editorSpawnerButton = $('#bean-editor-spawn');
const editorSpawnerCostText = $('#bean-editor-spawner-cost');
const editorStage = $('#bean-editor-stage');

const workerButton = $('#buy-bean-worker');
const workerCostText = $('#bean-worker-cost');
const workerOwnedText = $('#bean-worker-owned-count');
const bulkPurchaseButtons = [...document.querySelectorAll('.bean-buy-quantity button')];

const editorButton = $('#buy-bean-click-upgrade');
const editorCostText = $('#bean-click-upgrade-cost');
const editorOwnedText = $('#bean-click-upgrade-owned-count');

const mahjicButton = $('#buy-mahjic-upgrade');
const mahjicCostText = $('#mahjic-upgrade-cost');
const majikHandButton = $('#buy-majik-hand-upgrade');

const bikerButton = $('#buy-not-sus-biker-upgrade');
const bikerOwnedText = $('#bean-not-sus-biker-owned-count');
const bikerCostText = document.getElementById('not-sus-biker-upgrade-cost');
const coinNumberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const percentageNumberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const coinScales = [
    [1e33, 'Dec'],
    [1e30, 'Non'],
    [1e27, 'Oct'],
    [1e24, 'Sep'],
    [1e21, 'Sex'],
    [1e18, 'Qui'],
    [1e15, 'Qua'],
    [1e12, 'Tri'],
    [1e9, 'Bil'],
    [1e6, 'Mil']
];

function freshState() {
    return {
        coins: 0,
        lifetime: 0,
        workers: 0,
        clickUpgrades: 0,
        bikers: 0,
        bounceWorkers: [],
        nextBounceWorkerId: 1,
        bounceWorkerCosts: [1000, 5000, 100000],
        bounceCoinsEarned: 0,
        editorCoinsEarned: 0,
        bikerCooldownUntil: 0,
        globalEfficiency: 1,
        editorSpawnerCount: 0,
        editorSpawnerCost: 10000,
        hasMahjic: false,
        hasMajikHand: false,
        hasFastReward: false,
        workerCost: 100,
        clickCost: 1000,
        bikerCost: 20000
    };
}

let g = freshState();
const clickTimes = [];
let ready = false;
let lastIncome = Date.now();
let saveQueue = Promise.resolve();
let saveTimer;
let reportedError = false;
const bounceWorkerInstances = [];
const bouncePayoutLabels = [];
const editorTargets = [];
const editorSpawnQueue = [];
const editorSpawnGapMs = 1;
let lastEditorSpawnAt = 0;
let editorSpawnTimer;
const bounceWorkerImage = new Image();
bounceWorkerImage.src = 'images/bean-worker.png';
bounceWorkerImage.onload = () => drawBounceWorkers();
let bounceAnimationFrame = 0;
let lastBounceFrame = 0;
let canMergeWorkers = false;
let documentWasHidden = document.visibilityState === 'hidden';

function openDatabase() {
    if (!window.indexedDB) {
        return Promise.reject(new Error('No IndexedDB in this browser'));
    }

    return new Promise((resolve, reject) => {
        const request = window.indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('Save database is blocked by another tab'));
    });
}

const db = openDatabase();

function dbRun(database, mode, action) {
    return new Promise((resolve, reject) => {
        const tx = database.transaction(STORE, mode);
        const request = action(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = tx.onabort = () => reject(tx.error || request.error);
    });
}

const readSave = (database) => dbRun(database, 'readonly', (store) => store.get(SAVE_KEY));
const writeSave = (database, data) => dbRun(database, 'readwrite', (store) => store.put(data, SAVE_KEY));
const deleteSave = (database) => dbRun(database, 'readwrite', (store) => store.delete(SAVE_KEY));

function reportError(error) {
    if (reportedError) return;
    reportedError = true;
    console.error('Bean Clicker save error:', error);
    saveStatus.textContent = 'Progress could not be saved in this browser.';
    saveStatus.hidden = false;
}

function snapshot() {
    return {
        coins: g.coins,
        lifetimeCoins: g.lifetime,
        workers: g.workers,
        clickUpgrades: g.clickUpgrades,
        notSusBikers: g.bikers,
        bounceWorkers: g.bounceWorkers.map(({ id, type, level, incomeElapsedMs }) => ({
            id, type, level, incomeElapsedMs
        })),
        nextBounceWorkerId: g.nextBounceWorkerId,
        nextBounceWorkerCosts: [...g.bounceWorkerCosts],
        bounceCoinsEarned: g.bounceCoinsEarned,
        editorCoinsEarned: g.editorCoinsEarned,
        bikerCooldownUntil: g.bikerCooldownUntil,
        globalEfficiency: g.globalEfficiency,
        editorSpawnerCount: g.editorSpawnerCount,
        editorSpawnerCost: g.editorSpawnerCost,
        hasMahjicUpgrade: g.hasMahjic,
        hasMajikHandUpgrade: g.hasMajikHand,
        hasFastClickReward: g.hasFastReward,
        nextWorkerCost: g.workerCost,
        nextClickUpgradeCost: g.clickCost,
        nextNotSusBikerCost: g.bikerCost,
        lastActive: Date.now()
    };
}

function save(now = false) {
    if (!ready) return;
    const nothingYet = g.coins === 0 && g.lifetime === 0 && g.workers === 0
        && g.clickUpgrades === 0 && g.bikers === 0
        && g.bounceWorkers.length === 0
        && g.bounceCoinsEarned === 0
        && g.editorCoinsEarned === 0
        && g.bikerCooldownUntil === 0
        && g.globalEfficiency === 1
        && g.editorSpawnerCount === 0
        && g.editorSpawnerCost === 10000
        && !g.hasMahjic && !g.hasMajikHand && !g.hasFastReward;
    if (nothingYet) return;

    const persist = () => {
        saveTimer = undefined;
        const data = snapshot();
        saveQueue = saveQueue.catch(() => {}).then(async () => {
            await writeSave(await db, data);
        });
        saveQueue.catch(reportError);
    };

    window.clearTimeout(saveTimer);
    if (now) persist();
    else saveTimer = window.setTimeout(persist, 250);
}

function restore(data) {
    if (data === undefined) return 0;

    const ok = (n) => Number.isFinite(n) && n >= 0;
    const good = data
        && ok(data.coins)
        && ok(data.lifetimeCoins)
        && ok(data.lastActive)
        && Number.isInteger(data.workers) && data.workers >= 0
        && Number.isInteger(data.clickUpgrades) && data.clickUpgrades >= 0
        && data.nextWorkerCost >= 1
        && data.nextClickUpgradeCost >= 1
        && typeof data.hasMahjicUpgrade === 'boolean'
        && typeof data.hasMajikHandUpgrade === 'boolean'
        && typeof data.hasFastClickReward === 'boolean';
    if (!good) throw new Error('Saved progress is invalid');

    const validBounceWorkers = Array.isArray(data.bounceWorkers)
        && data.bounceWorkers.every((worker) => worker
            && Number.isInteger(worker.id) && worker.id > 0
            && Number.isInteger(worker.type) && worker.type >= 0 && worker.type < 3
            && Number.isInteger(worker.level) && worker.level >= 0
            && (worker.incomeElapsedMs === undefined
                || (Number.isFinite(worker.incomeElapsedMs) && worker.incomeElapsedMs >= 0 && worker.incomeElapsedMs < 3000)))
        && new Set(data.bounceWorkers.map((worker) => worker.id)).size === data.bounceWorkers.length;
    const legacyBounceCounts = Array.isArray(data.bounceWorkers)
        && data.bounceWorkers.length === 3
        && data.bounceWorkers.every((count) => Number.isSafeInteger(count) && count >= 0);
    const validBounceCosts = Array.isArray(data.nextBounceWorkerCosts)
        && data.nextBounceWorkerCosts.length === 3
        && data.nextBounceWorkerCosts.every((cost) => Number.isFinite(cost) && cost >= 1);

    g.coins = data.coins;
    g.lifetime = Math.max(data.lifetimeCoins, g.coins);
    g.workers = data.workers;
    g.clickUpgrades = data.clickUpgrades;
    g.bikers = typeof data.notSusBikers === 'number' ? data.notSusBikers : (data.hasNotSusBikerUpgrade ? 1 : 0);
    if ((validBounceWorkers || legacyBounceCounts) && validBounceCosts) {
        if (validBounceWorkers) {
            g.bounceWorkers = data.bounceWorkers.map(({ id, type, level, incomeElapsedMs }) => ({
                id, type, level, incomeElapsedMs: incomeElapsedMs || 0
            }));
        } else {
            let id = 0;
            g.bounceWorkers = data.bounceWorkers.flatMap((count, type) => Array.from(
                { length: count },
                () => ({ id: ++id, type, level: 0, incomeElapsedMs: 0 })
            ));
        }
        const nextId = Number.isInteger(data.nextBounceWorkerId) ? data.nextBounceWorkerId : 1;
        const highestId = g.bounceWorkers.reduce((highest, worker) => Math.max(highest, worker.id), 0);
        g.nextBounceWorkerId = Math.max(1, nextId, highestId + 1);
        g.bounceWorkerCosts = [...data.nextBounceWorkerCosts];
    }
    if (Number.isFinite(data.bounceCoinsEarned) && data.bounceCoinsEarned >= 0) {
        g.bounceCoinsEarned = data.bounceCoinsEarned;
    }
    if (Number.isFinite(data.editorCoinsEarned) && data.editorCoinsEarned >= 0) {
        g.editorCoinsEarned = data.editorCoinsEarned;
    }
    if (Number.isFinite(data.bikerCooldownUntil) && data.bikerCooldownUntil >= 0) {
        g.bikerCooldownUntil = data.bikerCooldownUntil;
    }
    if (Number.isFinite(data.globalEfficiency) && data.globalEfficiency > 0) {
        g.globalEfficiency = data.globalEfficiency;
    }
    if (Number.isInteger(data.editorSpawnerCount) && data.editorSpawnerCount >= 0
        && Number.isFinite(data.editorSpawnerCost) && data.editorSpawnerCost >= 10000) {
        g.editorSpawnerCount = data.editorSpawnerCount;
        g.editorSpawnerCost = data.editorSpawnerCost;
    }
    g.hasMahjic = data.hasMahjicUpgrade;
    g.hasMajikHand = data.hasMajikHandUpgrade;
    g.hasFastReward = data.hasFastClickReward;
    g.workerCost = data.nextWorkerCost;
    g.clickCost = data.nextClickUpgradeCost;
    g.bikerCost = data.nextNotSusBikerCost || (20000 * Math.pow(1.15, g.bikers));
    return offlineEarnings(data.lastActive);
}

const incomeEfficiency = () => (1.05 ** (g.workers + g.bikers)) * g.globalEfficiency;
const clickEfficiency = () => (1.05 ** g.bikers) * g.globalEfficiency;
const baseIncome = () => (
    g.workers * 0.5 * (g.hasMahjic ? 5 : 1) + g.bikers * 1000
) * incomeEfficiency();
const baseClick = () => {
    const editorEfficiency = g.hasMajikHand ? 5 : 1;
    const editorClickValue = 1.15 ** g.clickUpgrades;
    return (editorClickValue * editorEfficiency + g.bikers * 1000) * clickEfficiency();
};

function bonus() {
    const steps = Math.floor(g.lifetime / 1000);
    return {
        speed: Math.min(3, 1 + steps * 0.05),
        glow: Math.min(1, steps / 20)
    };
}

function offlineEarnings(lastActive) {
    const elapsedMs = Math.max(0, Date.now() - lastActive);
    const elapsed = elapsedMs / 1000;
    const rate = baseIncome();
    if (elapsed === 0) return 0;
    if (rate === 0) {
        const workerEarnings = accrueWorkerIncome(elapsedMs);
        g.coins += workerEarnings;
        g.lifetime += workerEarnings;
        g.bounceCoinsEarned += workerEarnings;
        return workerEarnings;
    }

    let leftMs = elapsedMs;
    let earned = 0;
    let workerEarnings = 0;
    let lifetime = g.lifetime;

    while (leftMs > 0) {
        const steps = Math.floor(lifetime / 1000);
        const speed = Math.min(3, 1 + steps * 0.05);
        if (speed >= 3) {
            const clickerEarnings = rate * speed * leftMs / 1000;
            const workerCoins = accrueWorkerIncome(leftMs);
            earned += clickerEarnings + workerCoins;
            workerEarnings += workerCoins;
            break;
        }

        const nextStep = (steps + 1) * 1000;
        const coinsPerSecond = rate * speed;
        const timeToStepMs = (nextStep - lifetime) / coinsPerSecond * 1000;
        const timeToWorkerPayoutMs = g.bounceWorkers.reduce(
            (time, worker) => Math.min(time, 3000 - (worker.incomeElapsedMs || 0)),
            Infinity
        );
        const segmentMs = Math.min(leftMs, timeToStepMs, timeToWorkerPayoutMs);
        const clickerEarnings = coinsPerSecond * segmentMs / 1000;
        const workerCoins = accrueWorkerIncome(segmentMs);
        earned += clickerEarnings + workerCoins;
        workerEarnings += workerCoins;
        lifetime += clickerEarnings + workerCoins;
        if (timeToStepMs <= segmentMs + 1e-7) lifetime = Math.max(lifetime, nextStep);
        leftMs = Math.max(0, leftMs - segmentMs);
    }

    g.coins += earned;
    g.lifetime += earned;
    g.bounceCoinsEarned += workerEarnings;
    return earned;
}

function accrueIncome(now, includeBounceIncome) {
    const elapsedMs = Math.max(0, now - lastIncome);
    const elapsed = elapsedMs / 1000;
    lastIncome = now;
    updateBikerCooldown();
    if (!ready || elapsed === 0) return;

    const workerEarnings = includeBounceIncome ? accrueWorkerIncome(elapsedMs) : 0;
    const totalEarnings = baseIncome() * bonus().speed * elapsed + workerEarnings;
    if (totalEarnings <= 0) return;

    g.bounceCoinsEarned += workerEarnings;
    addCoins(totalEarnings);
    updateDisplay();
}

function accrueWorkerIncome(elapsedMs) {
    return g.bounceWorkers.reduce((earned, worker) => {
        const progressMs = (worker.incomeElapsedMs || 0) + elapsedMs;
        const payouts = Math.floor((progressMs + 1e-7) / 3000);
        const remainderMs = progressMs - payouts * 3000;
        worker.incomeElapsedMs = remainderMs < 0 && remainderMs > -1e-7 ? 0 : remainderMs;
        return earned + payouts * getWorkerPayout(worker);
    }, 0);
}

function addCoins(amount) {
    g.coins += amount;
    g.lifetime += amount;
    save();
}

function format(amount, includeScale = true) {
    const roundedAmount = Number(amount.toFixed(1));
    const scale = coinScales.find(([threshold]) => Math.abs(roundedAmount) >= threshold);
    const formattedAmount = coinNumberFormat.format(roundedAmount);
    return scale && includeScale ? `${formattedAmount} (${scale[1]})` : formattedAmount;
}

function positionEditorTarget(target) {
    const maxX = Math.max(0, editorStage.clientWidth - 72);
    const maxY = Math.max(0, editorStage.clientHeight - 72);
    target.button.style.left = `${Math.random() * maxX}px`;
    target.button.style.top = `${Math.random() * maxY}px`;
}

function createEditorTarget() {
    const button = document.createElement('button');
    const image = document.createElement('img');
    const target = {
        button,
        visible: false,
        queuedForSpawn: true,
        nextChangeAt: Date.now()
    };
    button.className = 'bean-editor-target';
    button.type = 'button';
    button.hidden = true;
    button.setAttribute('aria-label', 'Click the Bean Editor to earn 2% of your current coins');
    image.src = 'images/bean-click-upgrade.png';
    image.alt = '';
    button.appendChild(image);
    button.addEventListener('click', () => collectEditorTarget(target));
    positionEditorTarget(target);
    editorStage.appendChild(button);
    editorTargets.push(target);
    editorSpawnQueue.push(target);
    scheduleEditorTargetSpawn();
}

function syncEditorTargets() {
    while (editorTargets.length < g.editorSpawnerCount) createEditorTarget();
    while (editorTargets.length > g.editorSpawnerCount) {
        const target = editorTargets.pop();
        target.button.remove();
        const queuedIndex = editorSpawnQueue.indexOf(target);
        if (queuedIndex !== -1) editorSpawnQueue.splice(queuedIndex, 1);
    }
}

function scheduleEditorTargetSpawn() {
    if (editorSpawnTimer !== undefined || editorsView.hidden || editorSpawnQueue.length === 0) return;
    editorSpawnTimer = window.setTimeout(() => {
        editorSpawnTimer = undefined;
        if (editorsView.hidden) return;
        const target = editorSpawnQueue.shift();
        if (editorTargets.includes(target) && target.queuedForSpawn) {
            const now = Date.now();
            target.queuedForSpawn = false;
            target.visible = true;
            target.nextChangeAt = now + 1000;
            target.button.hidden = false;
            positionEditorTarget(target);
            lastEditorSpawnAt = now;
        }
        scheduleEditorTargetSpawn();
    }, editorSpawnGapMs);
}

function updateEditorTargets() {
    if (editorsView.hidden) return;
    const now = Date.now();
    editorTargets.forEach((target) => {
        if (target.queuedForSpawn || !target.visible || now < target.nextChangeAt) return;
        target.visible = false;
        target.button.hidden = true;
        target.nextChangeAt = now + 1000;
    });

    if (now - lastEditorSpawnAt < editorSpawnGapMs) return;
    const target = editorTargets
        .filter((candidate) => !candidate.visible && now >= candidate.nextChangeAt)
        .sort((a, b) => a.nextChangeAt - b.nextChangeAt)[0];
    if (!target) return;

    target.visible = true;
    target.nextChangeAt = now + 1000;
    target.button.hidden = false;
    positionEditorTarget(target);
    lastEditorSpawnAt = now;
}

function collectEditorTarget(target) {
    if (!ready || editorsView.hidden || !target.visible) return;
    if (Date.now() >= target.nextChangeAt) {
        updateEditorTargets();
        return;
    }
    target.visible = false;
    target.nextChangeAt = Date.now() + 1000;
    const earned = g.coins * 0.02 * g.globalEfficiency;
    g.editorCoinsEarned += earned;
    showEditorReward(target, earned);
    target.button.hidden = true;
    addCoins(earned);
    updateDisplay();
}

function showEditorReward(target, amount) {
    const reward = document.createElement('span');
    reward.className = 'bean-editor-reward-float';
    reward.setAttribute('role', 'status');
    reward.setAttribute('aria-live', 'polite');
    reward.textContent = `+${format(amount)} Bean Coins`;
    reward.style.left = `${target.button.offsetLeft + target.button.offsetWidth / 2}px`;
    reward.style.top = `${target.button.offsetTop - 6}px`;
    editorsView.appendChild(reward);
    window.setTimeout(() => reward.remove(), 1000);
}

function buyEditorSpawner() {
    if (!ready || g.coins < g.editorSpawnerCost) return;
    g.coins -= g.editorSpawnerCost;
    g.editorSpawnerCount++;
    g.editorSpawnerCost = Math.ceil(g.editorSpawnerCost * 1.15);
    syncEditorTargets();
    updateDisplay();
    save();
}

function updateBikerCooldown() {
    const remaining = Math.max(0, Math.ceil((g.bikerCooldownUntil - Date.now()) / 1000));
    const hours = Math.floor(remaining / 3600);
    const minutes = Math.floor((remaining % 3600) / 60);
    const seconds = remaining % 60;
    bikerCooldownText.textContent = remaining
        ? [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':')
        : 'Ready';
    bikerRiskButton.disabled = !ready || remaining > 0;
}

function updateBounceShop(updateWorkerCounts = false) {
    bounceWorkerButtons.forEach((button) => {
        const type = Number(button.dataset.workerType);
        const cost = g.bounceWorkerCosts[type];
        button.querySelector('.bean-bounce-offer-rate').textContent =
            `${format(getWorkerPayout({ type, level: 0 }), false)} coins per bounce`;
        button.querySelector('.bean-bounce-offer-cost').textContent = `${format(cost)} coins`;
        button.disabled = !ready || g.coins < cost;
        button.setAttribute('aria-label', `Buy ${button.querySelector('.bean-bounce-offer-name').textContent} for ${format(cost)} Bean Coins`);
    });

    bounceBulkPurchaseButtons.forEach((button) => {
        const type = Number(button.dataset.bounceWorkerType);
        const quantity = Number(button.dataset.quantity);
        const quote = purchaseQuote(g.bounceWorkerCosts[type], quantity);
        const label = `Buy ${quantity} ${button.dataset.itemName} for ${format(quote.totalCost)} Bean Coins`;
        button.disabled = !ready || g.coins < quote.totalCost;
        button.setAttribute('aria-label', label);
        button.title = label;
    });

    if (updateWorkerCounts) {
        const typeCounts = [0, 0, 0];
        const levelCounts = new Map();
        g.bounceWorkers.forEach(({ type, level }) => {
            typeCounts[type]++;
            const key = `${type}:${level}`;
            levelCounts.set(key, (levelCounts.get(key) || 0) + 1);
        });
        bounceWorkerButtons.forEach((button) => {
            const type = Number(button.dataset.workerType);
            button.querySelector('.bean-bounce-offer-owned').textContent = `${typeCounts[type]} owned`;
        });
        canMergeWorkers = [...levelCounts.values()].some((count) => count >= 2);
    }

    mergeButton.disabled = !ready || !canMergeWorkers;
    mergeAllButton.disabled = !ready || !canMergeWorkers;
}

function getWorkerPayout(worker) {
    const payout = [100, 1000, 10000][worker.type]
        * (2.3 ** worker.level) * g.globalEfficiency;
    return Math.ceil(payout / 100) * 100;
}

function createBounceWorker(worker) {
    const size = Math.min(160, 42 * (1.3 ** worker.level));
    const angle = Math.random() * Math.PI * 2;
    const speed = (100 + Math.random() * 50) * (1.5 ** worker.level);
    const width = bounceArena.clientWidth;
    const height = bounceArena.clientHeight;
    return {
        ...worker,
        size,
        x: Math.random() * Math.max(0, width - size),
        y: Math.random() * Math.max(0, height - size),
        needsPlacement: !width || !height,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed
    };
}

function resizeBounceCanvas() {
    const width = bounceArena.clientWidth;
    const height = bounceArena.clientHeight;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * scale);
    const pixelHeight = Math.round(height * scale);

    if (bounceCanvas.width !== pixelWidth || bounceCanvas.height !== pixelHeight) {
        bounceCanvas.width = pixelWidth;
        bounceCanvas.height = pixelHeight;
        bounceContext.setTransform(scale, 0, 0, scale, 0, 0);
    }

    bounceWorkerInstances.forEach((worker) => {
        worker.size = Math.min(160, 42 * (1.3 ** worker.level));
        if (worker.needsPlacement && width && height) {
            worker.x = Math.random() * Math.max(0, width - worker.size);
            worker.y = Math.random() * Math.max(0, height - worker.size);
            worker.needsPlacement = false;
        } else {
            const maxX = Math.max(0, width - worker.size);
            const maxY = Math.max(0, height - worker.size);
            if (worker.x > maxX) worker.vx = -Math.abs(worker.vx);
            if (worker.y > maxY) worker.vy = -Math.abs(worker.vy);
            worker.x = Math.min(worker.x, maxX);
            worker.y = Math.min(worker.y, maxY);
        }
    });
}

function updateBounceWorkers() {
    const savedWorkers = new Map(g.bounceWorkers.map((worker) => [worker.id, worker]));
    for (let i = bounceWorkerInstances.length - 1; i >= 0; i--) {
        const savedWorker = savedWorkers.get(bounceWorkerInstances[i].id);
        if (!savedWorker) {
            bounceWorkerInstances.splice(i, 1);
            continue;
        }
        const previousLevel = bounceWorkerInstances[i].level;
        Object.assign(bounceWorkerInstances[i], savedWorker);
        if (savedWorker.level > previousLevel) {
            const speedMultiplier = 1.5 ** (savedWorker.level - previousLevel);
            bounceWorkerInstances[i].vx *= speedMultiplier;
            bounceWorkerInstances[i].vy *= speedMultiplier;
        }
        bounceWorkerInstances[i].size = Math.min(160, 42 * (1.3 ** savedWorker.level));
        savedWorkers.delete(savedWorker.id);
    }
    savedWorkers.forEach((worker) => {
        bounceWorkerInstances.push(createBounceWorker(worker));
    });

    resizeBounceCanvas();
    updateBounceShop(true);
    drawBounceWorkers();
    if (bounceWorkerInstances.length) startBounceAnimation();
    else stopBounceAnimation();
}

function drawBounceWorkers(now = performance.now()) {
    const width = bounceArena.clientWidth;
    const height = bounceArena.clientHeight;
    if (!width || !height) return;
    bounceContext.clearRect(0, 0, width, height);

    if (bounceWorkerImage.complete && bounceWorkerImage.naturalWidth) {
        bounceWorkerInstances.forEach((worker) => {
            bounceContext.save();
            bounceContext.filter = worker.type === 1
                ? 'hue-rotate(95deg) saturate(1.5)'
                : worker.type === 2 ? 'hue-rotate(245deg) saturate(1.6)' : 'none';
            bounceContext.drawImage(bounceWorkerImage, worker.x, worker.y, worker.size, worker.size);
            bounceContext.restore();
        });
    }

    for (let i = bouncePayoutLabels.length - 1; i >= 0; i--) {
        const label = bouncePayoutLabels[i];
        const progress = (now - label.createdAt) / 1000;
        if (progress >= 1) {
            bouncePayoutLabels.splice(i, 1);
            continue;
        }
        bounceContext.save();
        bounceContext.globalAlpha = 1 - progress;
        bounceContext.fillStyle = '#ffe600';
        bounceContext.strokeStyle = '#000000';
        bounceContext.lineWidth = 3;
        bounceContext.font = 'bold 14px sans-serif';
        bounceContext.textAlign = 'center';
        const text = `+${format(label.amount)}`;
        bounceContext.strokeText(text, label.x, label.y - 24 * progress);
        bounceContext.fillText(text, label.x, label.y - 24 * progress);
        bounceContext.restore();
    }
}

function advanceBounceAxis(position, velocity, elapsed, span) {
    if (span <= 0 || velocity === 0) return { position: 0, velocity: 0, wallHits: 0 };

    const period = span * 2;
    const start = velocity < 0 ? period - position : position;
    const end = start + Math.abs(velocity) * elapsed;
    const wallHits = Math.floor(end / span) - Math.floor(start / span);
    const phase = ((end % period) + period) % period;
    return {
        position: phase <= span ? phase : period - phase,
        velocity: Math.abs(velocity) * (phase < span ? 1 : -1),
        wallHits
    };
}

function animateBounceWorkers(now) {
    const elapsed = Math.max(0, (now - lastBounceFrame) / 1000);
    lastBounceFrame = now;
    let earnedCoins = 0;

    bounceWorkerInstances.forEach((worker) => {
        const horizontal = advanceBounceAxis(
            worker.x,
            worker.vx,
            elapsed,
            Math.max(0, bounceArena.clientWidth - worker.size)
        );
        const vertical = advanceBounceAxis(
            worker.y,
            worker.vy,
            elapsed,
            Math.max(0, bounceArena.clientHeight - worker.size)
        );
        worker.x = horizontal.position;
        worker.vx = horizontal.velocity;
        worker.y = vertical.position;
        worker.vy = vertical.velocity;
        const wallHits = horizontal.wallHits + vertical.wallHits;

        if (wallHits) {
            const payout = getWorkerPayout(worker);
            for (let hit = 0; hit < wallHits; hit++) {
                earnedCoins += payout;
                const lane = hit % 3;
                bouncePayoutLabels.push({
                    x: worker.x + worker.size / 2 + (lane - 1) * 18,
                    y: Math.max(18, worker.y - Math.floor(hit / 3) * 16),
                    amount: payout,
                    createdAt: now
                });
            }
        }
    });

    if (earnedCoins) {
        g.bounceCoinsEarned += earnedCoins;
        addCoins(earnedCoins);
        updateDisplay();
    }
    drawBounceWorkers(now);
    if (bounceWorkerInstances.length || bouncePayoutLabels.length) {
        bounceAnimationFrame = window.requestAnimationFrame(animateBounceWorkers);
    } else {
        bounceAnimationFrame = 0;
        return;
    }
}

function startBounceAnimation() {
    if (bounceAnimationFrame || !bounceWorkerInstances.length || workersView.hidden || document.visibilityState === 'hidden') return;
    lastBounceFrame = performance.now();
    bounceAnimationFrame = window.requestAnimationFrame(animateBounceWorkers);
}

function stopBounceAnimation() {
    window.cancelAnimationFrame(bounceAnimationFrame);
    bounceAnimationFrame = 0;
}

function buyBounceWorker(type, quantity = 1) {
    if (!ready || !Number.isInteger(type) || type < 0 || type >= g.bounceWorkerCosts.length) return;
    const quote = purchaseQuote(g.bounceWorkerCosts[type], quantity);
    if (g.coins < quote.totalCost) return;

    g.coins -= quote.totalCost;
    for (let i = 0; i < quantity; i++) {
        g.bounceWorkers.push({ id: g.nextBounceWorkerId++, type, level: 0, incomeElapsedMs: 0 });
    }
    g.bounceWorkerCosts[type] = quote.nextCost;
    updateDisplay();
    updateBounceWorkers();
    save();
}

function mergeOnePair() {
    const eligibleGroups = new Map();
    g.bounceWorkers.forEach((worker) => {
        const key = `${worker.type}:${worker.level}`;
        if (!eligibleGroups.has(key)) eligibleGroups.set(key, []);
        eligibleGroups.get(key).push(worker);
    });

    const groups = [...eligibleGroups.values()].filter((workers) => workers.length >= 2);
    const pairCount = groups.reduce((sum, workers) => sum + workers.length * (workers.length - 1) / 2, 0);
    if (!pairCount) return;

    let selectedPair = Math.floor(Math.random() * pairCount);
    const group = groups.find((workers) => {
        const pairs = workers.length * (workers.length - 1) / 2;
        if (selectedPair < pairs) return true;
        selectedPair -= pairs;
        return false;
    });
    let firstIndex = Math.floor(Math.random() * group.length);
    let secondIndex = Math.floor(Math.random() * (group.length - 1));
    if (secondIndex >= firstIndex) secondIndex++;
    const first = group[firstIndex];
    const second = group[secondIndex];

    first.level++;
    g.bounceWorkers = g.bounceWorkers.filter((worker) => worker.id !== second.id);
    updateDisplay();
    updateBounceWorkers();
    save();
}

function mergeAllPairs() {
    if (!ready) return;

    const workersByType = [[], [], []];
    g.bounceWorkers.forEach((worker) => {
        if (!workersByType[worker.type][worker.level]) workersByType[worker.type][worker.level] = [];
        workersByType[worker.type][worker.level].push(worker);
    });

    const removedIds = new Set();
    let mergedCount = 0;
    workersByType.forEach((levels) => {
        for (let level = 0; level < levels.length; level++) {
            const group = levels[level];
            if (!group) continue;
            while (group.length >= 2) {
                const survivor = group.pop();
                const removed = group.pop();
                removedIds.add(removed.id);
                survivor.level++;
                if (!levels[level + 1]) levels[level + 1] = [];
                levels[level + 1].push(survivor);
                mergedCount++;
            }
        }
    });

    if (!mergedCount) return;
    g.bounceWorkers = g.bounceWorkers.filter((worker) => !removedIds.has(worker.id));
    updateDisplay();
    updateBounceWorkers();
    save();
}

function setActiveTab(activeTab) {
    accrueIncome(Date.now(), workersView.hidden || documentWasHidden || document.visibilityState === 'hidden');
    const showClicker = activeTab === 'bean-clicker-tab';
    const showWorkers = activeTab === 'bean-workers-tab';
    const showEditors = activeTab === 'bean-editors-tab';
    clickerView.hidden = !showClicker;
    workersView.hidden = !showWorkers;
    bikerView.hidden = activeTab !== 'bean-biker-tab';
    editorsView.hidden = !showEditors;

    workerTabs.forEach((tab) => {
        const active = tab.id === activeTab;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
    });

    if (showWorkers) {
        updateBounceWorkers();
        startBounceAnimation();
    } else {
        stopBounceAnimation();
    }
    if (activeTab === 'bean-biker-tab') updateBikerCooldown();
    if (showEditors) {
        syncEditorTargets();
        scheduleEditorTargetSpawn();
        updateEditorTargets();
    }
}

function updateDisplay() {
    const { speed, glow } = bonus();
    panel.style.setProperty('--bean-speed', String(1 / speed));
    panel.style.setProperty('--bean-glow-blur', `${4 + glow * 18}px`);
    panel.style.setProperty('--bean-glow-opacity', String(0.15 + glow * 0.7));
    rain.classList.toggle('has-mahjic-upgrade', g.hasMahjic);
    rain.classList.toggle('has-majik-hand-upgrade', g.hasMajikHand);

    coinCount.textContent = format(g.coins);
    allTimeCount.textContent = format(g.lifetime, false);
    perSecondText.textContent = `${format(baseIncome() * speed, false)} coins per second`;
    const perClick = baseClick() * speed;
    perClickText.textContent = `${format(perClick, false)} ${perClick === 1 ? 'coin' : 'coins'} per click`;
    workersCoinCount.textContent = format(g.coins);
    workersTotalCount.textContent = String(
        g.bounceWorkers.reduce((total, worker) => total + (2 ** worker.level), 0)
    );
    workersEarnedCount.textContent = format(g.bounceCoinsEarned, false);
    const earnedShare = g.lifetime > 0 ? (g.bounceCoinsEarned / g.lifetime) * 100 : 0;
    workersEarnedPercent.textContent = earnedShare > 0 && earnedShare < 0.005
        ? '<0.01%'
        : `${percentageNumberFormat.format(earnedShare)}%`;
    editorsCoinCount.textContent = format(g.coins);
    editorsEarnedCount.textContent = format(g.editorCoinsEarned, false);
    const editorEarnedShare = g.lifetime > 0 ? (g.editorCoinsEarned / g.lifetime) * 100 : 0;
    editorsEarnedPercent.textContent = editorEarnedShare > 0 && editorEarnedShare < 0.005
        ? '<0.01%'
        : `${percentageNumberFormat.format(editorEarnedShare)}%`;
    editorSpawnerCostText.textContent = `${format(g.editorSpawnerCost)} coins`;
    editorSpawnerButton.setAttribute('aria-label', `Click Click to spawn a Bean Editor for ${format(g.editorSpawnerCost)} Bean Coins`);
    editorSpawnerButton.disabled = !ready || g.coins < g.editorSpawnerCost;
    updateBounceShop();

    workerCostText.textContent = format(g.workerCost);
    workerOwnedText.textContent = String(g.workers);
    workerOwnedText.setAttribute('aria-label', `${g.workers} Bean Workers owned`);
    workerButton.setAttribute('aria-label', `Buy Bean Worker for ${format(g.workerCost)} coins`);
    workerButton.disabled = !ready || g.coins < g.workerCost;

    editorCostText.textContent = format(g.clickCost);
    editorOwnedText.textContent = String(g.clickUpgrades);
    editorOwnedText.setAttribute('aria-label', `${g.clickUpgrades} Bean Editors owned`);
    editorButton.setAttribute('aria-label', `Buy Bean Editor for ${format(g.clickCost)} coins`);
    editorButton.disabled = !ready || g.coins < g.clickCost;

    mahjicButton.hidden = g.hasMahjic;
    mahjicButton.disabled = !ready || g.coins < 500;
    mahjicCostText.textContent = format(500);

    majikHandButton.hidden = g.hasMajikHand;
    majikHandButton.disabled = !ready || g.coins < 1000;

    if (bikerCostText) bikerCostText.textContent = format(Math.round(g.bikerCost));
    bikerOwnedText.textContent = String(g.bikers);
    bikerOwnedText.setAttribute('aria-label', `${g.bikers} NOT sus bikers owned`);
    bikerButton.setAttribute('aria-label', `Buy NOT sus biker for ${format(Math.round(g.bikerCost))} coins`);
    bikerButton.disabled = !ready || g.coins < g.bikerCost;
    updateBulkPurchaseButtons();

    coinButton.disabled = !ready;
    fastRewardButton.disabled = !ready;
    resetButton.disabled = !ready;
    updateBikerCooldown();
}

function updateTravelers() {
    const types = [
        { image: 'images/bean-worker.png', count: g.workers },
        { image: 'images/bean-click-upgrade.png', count: g.clickUpgrades },
        { image: 'images/bean-not-sus-biker.png', count: g.bikers }
    ];
    const fragment = document.createDocumentFragment();
    let n = 0;

    types.forEach(({ image, count }, typeIndex) => {
        for (let i = 0; i < Math.min(count, 50); i++) {
            const bean = document.createElement('img');
            const duration = 10 + ((i * 7 + typeIndex * 3) % 10);
            bean.src = image;
            bean.alt = '';
            bean.className = 'bean-traveler';
            bean.style.setProperty('--traveler-y', `${6 + ((n * 29) % 88)}%`);
            bean.style.setProperty('--traveler-duration', `${duration}s`);
            bean.style.setProperty('--traveler-delay', `${-((n * 2.7) % duration)}s`);
            fragment.appendChild(bean);
            n++;
        }
    });

    travelersBox.replaceChildren(fragment);
}

async function triggerBiker() {
    const now = Date.now();
    if (!ready || now < g.bikerCooldownUntil) return;

    const cooldownUntil = now + 10 * 60 * 60 * 1000;
    g.bikerCooldownUntil = cooldownUntil;
    const roll = Math.random() * 100;
    let result;

    if (roll < 30) {
        addCoins(g.coins);
        result = 'Doubled all your Bean Coins (30% chance).';
    } else if (roll < 60) {
        g.coins /= 2;
        result = 'Halved your Bean Coins (30% chance).';
    } else if (roll < 80) {
        g.globalEfficiency *= 0.5;
        result = 'Halved efficiency across all tabs (20% chance).';
    } else if (roll < 90) {
        addCoins(2);
        result = 'Gave you 2 Bean Coins (10% chance).';
    } else if (roll < 95) {
        g.bikers += 10;
        for (let i = 0; i < 10; i++) g.bikerCost = Math.ceil(g.bikerCost * 1.15);
        updateTravelers();
        result = 'Gave you 10 bikers (5% chance).';
    } else if (roll < 96) {
        g.globalEfficiency *= 100;
        result = 'Multiplied efficiency across all tabs by 100 (1% chance).';
    } else if (roll < 96.1) {
        const reset = await resetProgress(cooldownUntil, 'The biker reset all progress (0.1% chance).');
        bikerResultText.textContent = reset
            ? 'The biker reset all progress (0.1% chance).'
            : 'The biker could not reset progress because saving failed (0.1% chance).';
        return;
    } else if (roll < 96.101) {
        result = 'I stole all your luck, your welcome (0.001% chance).';
    } else {
        result = 'Nothing happened (3.899% chance).';
    }

    bikerResultText.textContent = result;
    updateDisplay();
    save();
}

async function loadGame() {
    try {
        const database = await db;
        const offline = restore(await readSave(database));
        ready = true;
        lastIncome = Date.now();
        saveStatus.hidden = true;
        updateDisplay();
        updateTravelers();
        updateBounceWorkers();

        if (offline > 0) {
            offlineText.textContent = `You earned ${format(offline)} Bean Coins while away!`;
            offlineText.hidden = false;
            window.setTimeout(() => {
                offlineText.hidden = true;
            }, 3000);
        }
        save();
    } catch (error) {
        reportError(error);
        ready = true;
        lastIncome = Date.now();
        updateDisplay();
        updateTravelers();
        updateBounceWorkers();
    }
}

updateDisplay();
updateTravelers();
fastRewardButton.hidden = true;
saveStatus.textContent = 'Loading saved progress...';
saveStatus.hidden = false;
loadGame();

window.setTimeout(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const beans = document.createDocumentFragment();
    for (let i = 0; i < 100; i++) {
        const bean = document.createElement('img');
        const duration = 8 + Math.random() * 14;
        bean.src = 'images/bean-rain.png';
        bean.alt = '';
        bean.className = 'bean-rain-drop';
        bean.style.setProperty('--bean-x', `${Math.random() * 100}%`);
        bean.style.setProperty('--bean-size', `${8 + Math.random() * 10}px`);
        bean.style.setProperty('--bean-duration', `${duration}s`);
        bean.style.setProperty('--bean-delay', `${-Math.random() * duration}s`);
        beans.appendChild(bean);
    }
    rain.appendChild(beans);
}, 0);

coinButton.addEventListener('click', () => {
    if (!ready) return;
    const now = Date.now();

    clickTimes.push(now);
    while (clickTimes[0] <= now - 1000) clickTimes.shift();

    addCoins(baseClick() * bonus().speed);

    if (g.coins >= 100 && clickTimes.length > 10 && !g.hasFastReward) {
        fastRewardButton.hidden = false;
    }
    updateDisplay();

    coinButton.classList.remove('is-clicked');
    void coinButton.offsetWidth;
    coinButton.classList.add('is-clicked');
});

coinButton.addEventListener('animationend', () => {
    coinButton.classList.remove('is-clicked');
});

fastRewardButton.addEventListener('click', () => {
    if (!ready || g.hasFastReward) return;
    addCoins(1000);
    g.hasFastReward = true;
    fastRewardButton.hidden = true;
    updateDisplay();
    save();
});

workerTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => setActiveTab(tab.id));
    tab.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const nextIndex = (index + (event.key === 'ArrowRight' ? 1 : -1) + workerTabs.length) % workerTabs.length;
        workerTabs[nextIndex].focus();
        setActiveTab(workerTabs[nextIndex].id);
    });
});

bounceWorkerButtons.forEach((button) => {
    button.addEventListener('click', () => buyBounceWorker(Number(button.dataset.workerType)));
});
bounceBulkPurchaseButtons.forEach((button) => {
    button.addEventListener('click', () => {
        buyBounceWorker(Number(button.dataset.bounceWorkerType), Number(button.dataset.quantity));
    });
});

mergeButton.addEventListener('click', mergeOnePair);
mergeAllButton.addEventListener('click', mergeAllPairs);
bikerRiskButton.addEventListener('click', triggerBiker);
editorSpawnerButton.addEventListener('click', buyEditorSpawner);
window.setInterval(updateEditorTargets, 100);

window.addEventListener('resize', () => {
    if (!editorsView.hidden) {
        editorTargets.forEach(positionEditorTarget);
    }
    if (workersView.hidden) return;
    resizeBounceCanvas();
    drawBounceWorkers();
});

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
        accrueIncome(Date.now(), workersView.hidden);
        documentWasHidden = true;
        stopBounceAnimation();
        save(true);
    } else {
        accrueIncome(Date.now(), true);
        documentWasHidden = false;
        startBounceAnimation();
    }
});

function purchaseQuote(cost, quantity) {
    let totalCost = 0;
    let nextCost = cost;
    for (let i = 0; i < quantity; i++) {
        totalCost += nextCost;
        nextCost = Math.ceil(nextCost * 1.15);
    }
    return { totalCost, nextCost };
}

function updateBulkPurchaseButtons() {
    bulkPurchaseButtons.forEach((button) => {
        const quantity = Number(button.dataset.quantity);
        const quote = purchaseQuote(g[button.dataset.costKey], quantity);
        const itemName = button.dataset.itemName;
        const label = `Buy ${quantity} ${itemName} for ${format(quote.totalCost)} coins`;
        button.disabled = !ready || g.coins < quote.totalCost;
        button.setAttribute('aria-label', label);
        button.title = label;
    });
}

function buyCounted(countKey, costKey, quantity = 1) {
    if (!ready) return;
    const quote = purchaseQuote(g[costKey], quantity);
    if (g.coins < quote.totalCost) return;
    g.coins -= quote.totalCost;
    g[countKey] += quantity;
    g[costKey] = quote.nextCost;
    updateDisplay();
    updateTravelers();
    save();
}

workerButton.addEventListener('click', () => buyCounted('workers', 'workerCost'));
editorButton.addEventListener('click', () => buyCounted('clickUpgrades', 'clickCost'));
bikerButton.addEventListener('click', () => buyCounted('bikers', 'bikerCost'));
bulkPurchaseButtons.forEach((button) => {
    button.addEventListener('click', () => {
        buyCounted(button.dataset.countKey, button.dataset.costKey, Number(button.dataset.quantity));
    });
});

mahjicButton.addEventListener('click', () => {
    if (!ready || g.hasMahjic || g.coins < 500) return;
    g.coins -= 500;
    g.hasMahjic = true;
    updateDisplay();
    save();
});

majikHandButton.addEventListener('click', () => {
    if (!ready || g.hasMajikHand || g.coins < 1000) return;
    g.coins -= 1000;
    g.hasMajikHand = true;
    updateDisplay();
    save();
});

window.setInterval(() => {
    accrueIncome(Date.now(), workersView.hidden || documentWasHidden || document.visibilityState === 'hidden');
}, 1000);

window.setInterval(save, 10000);
window.addEventListener('pagehide', () => {
    accrueIncome(Date.now(), workersView.hidden || documentWasHidden || document.visibilityState === 'hidden');
    save(true);
    stopBounceAnimation();
});

async function resetProgress(bikerCooldownUntil = 0, statusMessage = 'Progress reset.') {
    if (!ready) return false;
    ready = false;
    window.clearTimeout(saveTimer);
    saveTimer = undefined;
    updateDisplay();

    try {
        await saveQueue.catch(() => {});
        await deleteSave(await db);
        g = freshState();
        syncEditorTargets();
        g.bikerCooldownUntil = bikerCooldownUntil;
        bouncePayoutLabels.length = 0;
        lastIncome = Date.now();
        ready = true;
        offlineText.hidden = true;
        fastRewardButton.hidden = true;
        bikerResultText.textContent = '';
        updateDisplay();
        updateTravelers();
        updateBounceWorkers();
        saveStatus.textContent = statusMessage;
        saveStatus.hidden = false;
        window.setTimeout(() => {
            if (saveStatus.textContent === statusMessage) saveStatus.hidden = true;
        }, 2000);
        save(true);
        return true;
    } catch (error) {
        ready = true;
        updateDisplay();
        reportError(error);
        save();
        return false;
    }
}

resetButton.addEventListener('click', () => resetProgress());

const bgm = new Audio('audio/477069_Background-Music-loop.mp3');
bgm.loop = true;

const musicToggle = $('#bean-music-toggle');
musicToggle.addEventListener('click', () => {
    bgm.muted = !bgm.muted;
    musicToggle.setAttribute('aria-pressed', String(bgm.muted));
    musicToggle.title = bgm.muted ? 'Unmute music' : 'Mute music';
    musicToggle.setAttribute('aria-label', bgm.muted ? 'Unmute music' : 'Mute music');
});

document.addEventListener('click', () => {
    if (bgm.paused) bgm.play().catch(() => {});
}, { once: true });