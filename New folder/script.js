/**
 * RANDOM — Smart Assignment Platform
 * Step-by-Step Shuffled Single Draw & Auto-Removal Logic
 */

(() => {
    'use strict';

    // =========================================================================
    // 1. KONFIGURATSIYA VA HOLAT
    // =========================================================================
    const MAX_ITEMS_LIMIT = 50;
    const ASSIGNMENT_TYPE = 'RANDOM — TASODIFIY';

    const state = {
        topics: [],              // Hozirgi mavzular ro'yxati (matnlar)
        participants: [],        // Hozirgi ishtirokchilar ro'yxati (matnlar)
        shuffledQueue: [],       // Aralashtirilgan ishtirokchilar navbati
        topicCycleDeck: [],      // Mavzular sikli (takrorlanmasligi uchun)
        drawnResults: [],        // Bosishlar davomida chiqarilgan natijalar ro'yxati
        lastSignature: '',       // Ro'yxat o'zgarganini aniqlash uchun imzo
        currentView: 'cards',
        isProcessing: false,
        editingTarget: null
    };

    // =========================================================================
    // 2. DOM ELEMENTLARINI BOG'LASH
    // =========================================================================
    const dom = {
        topicsTextarea: document.getElementById('topicsTextarea'),
        participantsTextarea: document.getElementById('participantsTextarea'),
        topicCount: document.getElementById('topicCount'),
        participantCount: document.getElementById('participantCount'),
        topicDupWarning: document.getElementById('topicDupWarning'),
        participantDupWarning: document.getElementById('participantDupWarning'),

        quickTopicInput: document.getElementById('quickTopicInput'),
        addTopicBtn: document.getElementById('addTopicBtn'),
        quickParticipantInput: document.getElementById('quickParticipantInput'),
        addParticipantBtn: document.getElementById('addParticipantBtn'),

        manageTopicsBtn: document.getElementById('manageTopicsBtn'),
        clearTopicsBtn: document.getElementById('clearTopicsBtn'),
        manageParticipantsBtn: document.getElementById('manageParticipantsBtn'),
        clearParticipantsBtn: document.getElementById('clearParticipantsBtn'),

        runRandomBtn: document.getElementById('runRandomBtn'),
        validationBanner: document.getElementById('validationBanner'),

        resultsSection: document.getElementById('resultsSection'),
        resultsTimestamp: document.getElementById('resultsTimestamp'),
        statRemainingParticipants: document.getElementById('statRemainingParticipants'),
        statRemainingTopics: document.getElementById('statRemainingTopics'),
        statDrawnCount: document.getElementById('statDrawnCount'),

        reRandomBtn: document.getElementById('reRandomBtn'),
        altResultsBtn: document.getElementById('altResultsBtn'),
        cardViewBtn: document.getElementById('cardViewBtn'),
        tableViewBtn: document.getElementById('tableViewBtn'),
        copyResultsBtn: document.getElementById('copyResultsBtn'),
        downloadTxtBtn: document.getElementById('downloadTxtBtn'),
        printResultsBtn: document.getElementById('printResultsBtn'),
        clearResultsBtn: document.getElementById('clearResultsBtn'),

        resultsCardsContainer: document.getElementById('resultsCardsContainer'),
        resultsTableContainer: document.getElementById('resultsTableContainer'),
        resultsTableBody: document.getElementById('resultsTableBody'),

        shuffleOverlay: document.getElementById('shuffleOverlay'),
        shuffleTicker: document.getElementById('shuffleTicker'),

        editModal: document.getElementById('editModal'),
        editModalTitle: document.getElementById('editModalTitle'),
        editableItemsList: document.getElementById('editableItemsList'),
        closeEditModalBtn: document.getElementById('closeEditModalBtn'),
        saveEditModalBtn: document.getElementById('saveEditModalBtn'),

        helpBtn: document.getElementById('helpBtn'),
        helpModal: document.getElementById('helpModal'),
        closeHelpModalBtn: document.getElementById('closeHelpModalBtn'),
        okHelpModalBtn: document.getElementById('okHelpModalBtn'),

        toastContainer: document.getElementById('toastContainer')
    };

    // =========================================================================
    // 3. YORDAMCHI FUNKSIYALAR
    // =========================================================================

    function normalizeName(rawName) {
        if (typeof rawName !== 'string') return '';
        return rawName
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[\u2018\u2019\u201B\u2032\u02BC\u02BB\u02B9\u02BE\u0060\u00B4]/g, "'")
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    function parseLines(text) {
        return text
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(line => line.length > 0);
    }

    function fisherYatesShuffle(array) {
        const arr = [...array];
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    function hasDuplicates(items, isNameList = false) {
        const seen = new Set();
        for (const item of items) {
            const key = isNameList ? normalizeName(item) : item.toLowerCase().replace(/\s+/g, ' ');
            if (seen.has(key)) return true;
            seen.add(key);
        }
        return false;
    }

    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        dom.toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(20px)';
            toast.style.transition = 'all 0.25s ease';
            setTimeout(() => toast.remove(), 260);
        }, 3200);
    }

    function setBanner(message, type = 'error') {
        if (!message) {
            dom.validationBanner.classList.add('hidden');
            dom.validationBanner.textContent = '';
            return;
        }
        dom.validationBanner.className = `validation-banner ${type}`;
        dom.validationBanner.textContent = message;
    }

    function buildTopicsWithOriginalNumbers(topicStrings) {
        return topicStrings.map((title, idx) => ({
            originalNumber: idx + 1,
            title
        }));
    }

    function rebuildShuffledQueueIfNeeded(forceRebuild = false) {
        const signature = `${state.participants.join('||')}##${state.topics.join('||')}`;
        const listChanged = signature !== state.lastSignature;

        if (forceRebuild || listChanged || state.shuffledQueue.length === 0) {
            state.shuffledQueue = fisherYatesShuffle([...state.participants]);
            state.lastSignature = signature;
        }

        // Mavzular sikli bo'sh bo'lsa yoki ro'yxat o'zgargan bo'lsa, mavzularni aralashtirib yangi sikl yaratamiz
        if (forceRebuild || listChanged || state.topicCycleDeck.length === 0) {
            const indexedTopics = buildTopicsWithOriginalNumbers(state.topics);
            state.topicCycleDeck = fisherYatesShuffle(indexedTopics);
        }
    }

    // =========================================================================
    // 4. RO'YXATLARNI BOSHQARISH VA SINXRONLASH
    // =========================================================================

    function syncInputState(target, updateTextarea = false) {
        const isTopics = target === 'topics';
        const textarea = isTopics ? dom.topicsTextarea : dom.participantsTextarea;
        const countEl = isTopics ? dom.topicCount : dom.participantCount;
        const dupEl = isTopics ? dom.topicDupWarning : dom.participantDupWarning;

        let items = parseLines(textarea.value);

        if (items.length > MAX_ITEMS_LIMIT) {
            items = items.slice(0, MAX_ITEMS_LIMIT);
            textarea.value = items.join('\n');
            showToast(`Maksimal limit ${MAX_ITEMS_LIMIT} ta! Ortiqcha qatorlar cheklandi.`, 'warning');
        } else if (updateTextarea) {
            textarea.value = items.join('\n');
        }

        if (isTopics) {
            state.topics = items;
        } else {
            state.participants = items;
        }

        countEl.textContent = items.length;
        const pill = countEl.parentElement;
        if (items.length >= MAX_ITEMS_LIMIT) {
            pill.classList.add('limit-reached');
        } else {
            pill.classList.remove('limit-reached');
        }

        if (hasDuplicates(items, !isTopics)) {
            dupEl.classList.remove('hidden');
        } else {
            dupEl.classList.add('hidden');
        }

        if (state.topics.length > 0 && state.participants.length > 0) {
            setBanner(null);
        }
    }

    function addQuickItem(target) {
        const isTopics = target === 'topics';
        const input = isTopics ? dom.quickTopicInput : dom.quickParticipantInput;
        const textarea = isTopics ? dom.topicsTextarea : dom.participantsTextarea;
        const currentList = isTopics ? state.topics : state.participants;

        const val = input.value.trim();
        if (!val) {
            showToast('Iltimos, avval matn kiriting.', 'warning');
            input.focus();
            return;
        }

        if (currentList.length >= MAX_ITEMS_LIMIT) {
            showToast(`Maksimal ${MAX_ITEMS_LIMIT} ta element kiritish mumkin!`, 'error');
            return;
        }

        const updatedList = [...currentList, val];
        textarea.value = updatedList.join('\n');
        input.value = '';
        syncInputState(target);
        showToast(isTopics ? 'Yangi mavzu qo‘shildi.' : 'Yangi ishtirokchi qo‘shildi.', 'success');
    }

    function clearList(target) {
        const isTopics = target === 'topics';
        const textarea = isTopics ? dom.topicsTextarea : dom.participantsTextarea;
        if (!textarea.value.trim()) return;

        textarea.value = '';
        syncInputState(target);
        showToast(isTopics ? 'Mavzular ro‘yxati tozalandi.' : 'Ishtirokchilar ro‘yxati tozalandi.', 'info');
    }

    function openEditModal(target) {
        const isTopics = target === 'topics';
        const items = isTopics ? state.topics : state.participants;

        if (items.length === 0) {
            showToast(isTopics ? 'Tahrirlash uchun mavzular yo‘q.' : 'Tahrirlash uchun ishtirokchilar yo‘q.', 'warning');
            return;
        }

        state.editingTarget = target;
        dom.editModalTitle.textContent = isTopics ? 'Mavzularni tahrirlash' : 'Ishtirokchilarni tahrirlash';
        dom.editableItemsList.innerHTML = '';

        items.forEach((item, idx) => {
            const li = document.createElement('li');
            li.className = 'editable-item';

            const numSpan = document.createElement('span');
            numSpan.className = 'editable-index';
            numSpan.textContent = `${idx + 1}.`;

            const input = document.createElement('input');
            input.type = 'text';
            input.className = 'input-field';
            input.value = item;

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'btn btn-danger-ghost btn-sm';
            delBtn.textContent = '🗑️';
            delBtn.title = 'O‘chirish';
            delBtn.addEventListener('click', () => {
                li.remove();
                Array.from(dom.editableItemsList.children).forEach((row, newIdx) => {
                    row.querySelector('.editable-index').textContent = `${newIdx + 1}.`;
                });
            });

            li.append(numSpan, input, delBtn);
            dom.editableItemsList.appendChild(li);
        });

        dom.editModal.classList.remove('hidden');
    }

    function saveEditModal() {
        if (!state.editingTarget) return;
        const isTopics = state.editingTarget === 'topics';
        const textarea = isTopics ? dom.topicsTextarea : dom.participantsTextarea;

        const updatedItems = Array.from(dom.editableItemsList.querySelectorAll('input'))
            .map(inp => inp.value.trim())
            .filter(val => val.length > 0)
            .slice(0, MAX_ITEMS_LIMIT);

        textarea.value = updatedItems.join('\n');
        syncInputState(state.editingTarget);
        dom.editModal.classList.add('hidden');
        state.editingTarget = null;
        showToast('O‘zgarishlar saqlandi.', 'success');
    }

    // =========================================================================
    // 5. BITTA O'QUVCHI VA BITTA MAVZUNI CHIQARISH + O'CHIRISH ALGORITMI
    // =========================================================================

    function drawSingleAssignment() {
        rebuildShuffledQueueIfNeeded(false);

        if (state.shuffledQueue.length === 0 || state.topics.length === 0) {
            return null;
        }

        // 1. Tasodifiy ketma-ketlikdan 1 ta ishtirokchini olish
        const selectedParticipant = state.shuffledQueue.shift();

        // 2. Mavzular siklidan 1 ta mavzuni olish (siklda takrorlanmasligi uchun)
        if (state.topicCycleDeck.length === 0) {
            const indexedTopics = buildTopicsWithOriginalNumbers(state.topics);
            state.topicCycleDeck = fisherYatesShuffle(indexedTopics);
        }
        const selectedTopicObj = state.topicCycleDeck.shift();

        // 3. Tanlangan ishtirokchini asosiy ro'yxatdan o'chirish
        const pIndex = state.participants.indexOf(selectedParticipant);
        if (pIndex !== -1) {
            state.participants.splice(pIndex, 1);
            dom.participantsTextarea.value = state.participants.join('\n');
            syncInputState('participants');
        }

        // 4. Tanlangan mavzuni asosiy ro'yxatdan o'chirish
        const tIndex = state.topics.indexOf(selectedTopicObj.title);
        if (tIndex !== -1) {
            state.topics.splice(tIndex, 1);
            dom.topicsTextarea.value = state.topics.join('\n');
            syncInputState('topics');
        }

        // Yangi ro'yxat holatiga mos imzoni yangilash
        state.lastSignature = `${state.participants.join('||')}##${state.topics.join('||')}`;

        const drawNumber = state.drawnResults.length + 1;
        const record = {
            drawNumber,
            participantName: selectedParticipant,
            topicNumber: selectedTopicObj.originalNumber,
            topicTitle: selectedTopicObj.title,
            type: ASSIGNMENT_TYPE
        };

        state.drawnResults.push(record);
        return record;
    }

    // =========================================================================
    // 6. NATIJALARNI VIZUALIZATSIYA QILISH (RENDER)
    // =========================================================================

    function renderResults() {
        const now = new Date();
        dom.resultsTimestamp.textContent = `Oxirgi yangilanish: ${now.toLocaleTimeString('uz-UZ')} | ${now.toLocaleDateString('uz-UZ')}`;

        dom.statRemainingParticipants.textContent = state.participants.length;
        dom.statRemainingTopics.textContent = state.topics.length;
        dom.statDrawnCount.textContent = state.drawnResults.length;

        dom.resultsCardsContainer.innerHTML = '';
        state.drawnResults.forEach((item, index) => {
            const card = document.createElement('article');
            card.className = 'result-card';
            card.style.animationDelay = `${Math.min(index * 0.03, 0.8)}s`;

            const cardTop = document.createElement('div');
            cardTop.className = 'card-top';

            const posBadge = document.createElement('span');
            posBadge.className = 'pos-badge';
            posBadge.textContent = `${item.drawNumber}-navbat`;

            const typeBadge = document.createElement('span');
            typeBadge.className = 'type-badge type-random';
            typeBadge.textContent = item.type;

            cardTop.append(posBadge, typeBadge);

            const nameEl = document.createElement('h3');
            nameEl.className = 'participant-name';
            nameEl.textContent = item.participantName;

            const topicBox = document.createElement('div');
            topicBox.className = 'topic-box';

            const topicMeta = document.createElement('div');
            topicMeta.className = 'topic-meta';
            topicMeta.textContent = `Mavzu №${item.topicNumber}`;

            const topicText = document.createElement('div');
            topicText.className = 'topic-text';
            topicText.textContent = item.topicTitle;

            topicBox.append(topicMeta, topicText);
            card.append(cardTop, nameEl, topicBox);
            dom.resultsCardsContainer.appendChild(card);
        });

        dom.resultsTableBody.innerHTML = '';
        state.drawnResults.forEach(item => {
            const tr = document.createElement('tr');

            const tdPos = document.createElement('td');
            tdPos.textContent = item.drawNumber;

            const tdName = document.createElement('td');
            tdName.style.fontWeight = '600';
            tdName.textContent = item.participantName;

            const tdTopicNum = document.createElement('td');
            tdTopicNum.textContent = `№${item.topicNumber}`;

            const tdTopicTitle = document.createElement('td');
            tdTopicTitle.textContent = item.topicTitle;

            const tdType = document.createElement('td');
            const badge = document.createElement('span');
            badge.className = 'type-badge type-random';
            badge.textContent = item.type;
            tdType.appendChild(badge);

            tr.append(tdPos, tdName, tdTopicNum, tdTopicTitle, tdType);
            dom.resultsTableBody.appendChild(tr);
        });

        dom.resultsSection.classList.remove('hidden');
        switchResultView(state.currentView);
    }

    function switchResultView(view) {
        state.currentView = view;
        if (view === 'cards') {
            dom.resultsCardsContainer.classList.remove('hidden');
            dom.resultsTableContainer.classList.add('hidden');
            dom.cardViewBtn.classList.add('active');
            dom.tableViewBtn.classList.remove('active');
        } else {
            dom.resultsCardsContainer.classList.add('hidden');
            dom.resultsTableContainer.classList.remove('hidden');
            dom.tableViewBtn.classList.add('active');
            dom.cardViewBtn.classList.remove('active');
        }
    }

    // =========================================================================
    // 7. RANDOM JARAYONINI ISHGA TUSHIRISH VA ANIMATSIYA
    // =========================================================================

    function triggerSingleDraw(scrollToResults = true, reshuffleQueue = false) {
        if (state.isProcessing) return;

        syncInputState('topics');
        syncInputState('participants');

        const topicsCount = state.topics.length;
        const participantsCount = state.participants.length;

        if (topicsCount === 0 && participantsCount === 0) {
            setBanner('⚠️ Ro‘yxatlarda ishtirokchi yoki mavzu qolmadi! Iltimos, ma’lumot kiriting.', 'error');
            showToast('Ro‘yxatlar bo‘sh!', 'error');
            return;
        }
        if (topicsCount === 0) {
            setBanner('⚠️ Mavzular qolmadi! Davom etish uchun yangi mavzu kiriting.', 'error');
            dom.topicsTextarea.focus();
            return;
        }
        if (participantsCount === 0) {
            setBanner('⚠️ Ishtirokchilar qolmadi! Davom etish uchun yangi ishtirokchi kiriting.', 'error');
            dom.participantsTextarea.focus();
            return;
        }

        if (reshuffleQueue) {
            rebuildShuffledQueueIfNeeded(true);
            showToast('Navbat ketma-ketligi qayta aralashtirildi.', 'info');
        }

        const dupTopics = hasDuplicates(state.topics, false);
        const dupParticipants = hasDuplicates(state.participants, true);
        if (dupTopics || dupParticipants) {
            setBanner('ℹ️ Eslatma: Ro‘yxatda takroriy qatorlar aniqlandi, ammo taqsimot davom ettirilmoqda.', 'warning');
        } else {
            setBanner(null);
        }

        state.isProcessing = true;
        dom.runRandomBtn.disabled = true;
        dom.reRandomBtn.disabled = true;
        dom.altResultsBtn.disabled = true;

        dom.shuffleOverlay.classList.remove('hidden');

        const tickerInterval = setInterval(() => {
            const randTopic = state.topics[Math.floor(Math.random() * state.topics.length)];
            const randUser = state.participants[Math.floor(Math.random() * state.participants.length)];
            dom.shuffleTicker.textContent = `${randUser} ↔ ${randTopic}`;
        }, 80);

        setTimeout(() => {
            clearInterval(tickerInterval);

            const drawn = drawSingleAssignment();
            if (drawn) {
                renderResults();
                showToast(`${drawn.drawNumber}-navbat: ${drawn.participantName} tanlandi va ro‘yxatdan o‘chirildi!`, 'success');
            }

            dom.shuffleOverlay.classList.add('hidden');
            state.isProcessing = false;
            dom.runRandomBtn.disabled = false;
            dom.reRandomBtn.disabled = false;
            dom.altResultsBtn.disabled = false;

            if (scrollToResults) {
                dom.resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }, 550);
    }

    // =========================================================================
    // 8. EKSPORT, NUSXALASH VA CHOP ETISH FUNKSIYALARI
    // =========================================================================

    function formatResultsAsPlainText() {
        if (state.drawnResults.length === 0) return '';

        const lines = [
            '====================================================',
            'RANDOM — BOSQICHMA-BOSQICH TAQSIMOT NATIJALARI',
            `Sana: ${new Date().toLocaleString('uz-UZ')}`,
            `Chiqarilgan juftliklar soni: ${state.drawnResults.length}`,
            '====================================================',
            ''
        ];

        state.drawnResults.forEach(item => {
            lines.push(`${item.drawNumber}-navbat: ${item.participantName}`);
            lines.push(`   Mavzu [№${item.topicNumber}]: ${item.topicTitle}`);
            lines.push(`   Holat: ${item.type}`);
            lines.push('----------------------------------------------------');
        });

        return lines.join('\n');
    }

    async function copyResultsToClipboard() {
        if (state.drawnResults.length === 0) return;
        const text = formatResultsAsPlainText();

        try {
            await navigator.clipboard.writeText(text);
            showToast('Natijalar buferga nusxalandi!', 'success');
        } catch {
            const tempArea = document.createElement('textarea');
            tempArea.value = text;
            document.body.appendChild(tempArea);
            tempArea.select();
            document.execCommand('copy');
            tempArea.remove();
            showToast('Natijalar nusxalandi!', 'success');
        }
    }

    function downloadResultsAsTxt() {
        if (state.drawnResults.length === 0) return;
        const text = formatResultsAsPlainText();
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);

        const link = document.createElement('a');
        link.href = url;
        link.download = `RANDOM_taqsimot_${new Date().toISOString().slice(0, 10)}.txt`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);

        showToast('TXT fayl yuklab olindi.', 'success');
    }

    function clearResults() {
        state.drawnResults = [];
        state.shuffledQueue = [];
        state.topicCycleDeck = [];
        dom.resultsCardsContainer.innerHTML = '';
        dom.resultsTableBody.innerHTML = '';
        dom.resultsSection.classList.add('hidden');
        showToast('Natijalar tarixi tozalandi.', 'info');
    }

    // =========================================================================
    // 9. HODISA TINGLOVCHILARI (EVENT LISTENERS)
    // =========================================================================

    function initEventListeners() {
        dom.topicsTextarea.addEventListener('input', () => syncInputState('topics'));
        dom.participantsTextarea.addEventListener('input', () => syncInputState('participants'));

        dom.addTopicBtn.addEventListener('click', () => addQuickItem('topics'));
        dom.quickTopicInput.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
                e.preventDefault();
                addQuickItem('topics');
            }
        });

        dom.addParticipantBtn.addEventListener('click', () => addQuickItem('participants'));
        dom.quickParticipantInput.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
                e.preventDefault();
                addQuickItem('participants');
            }
        });

        dom.clearTopicsBtn.addEventListener('click', () => clearList('topics'));
        dom.clearParticipantsBtn.addEventListener('click', () => clearList('participants'));

        dom.manageTopicsBtn.addEventListener('click', () => openEditModal('topics'));
        dom.manageParticipantsBtn.addEventListener('click', () => openEditModal('participants'));

        dom.closeEditModalBtn.addEventListener('click', () => dom.editModal.classList.add('hidden'));
        dom.saveEditModalBtn.addEventListener('click', saveEditModal);

        dom.runRandomBtn.addEventListener('click', () => triggerSingleDraw(true, false));
        dom.reRandomBtn.addEventListener('click', () => triggerSingleDraw(false, false));
        dom.altResultsBtn.addEventListener('click', () => triggerSingleDraw(false, true));

        dom.cardViewBtn.addEventListener('click', () => switchResultView('cards'));
        dom.tableViewBtn.addEventListener('click', () => switchResultView('table'));

        dom.copyResultsBtn.addEventListener('click', copyResultsToClipboard);
        dom.downloadTxtBtn.addEventListener('click', downloadResultsAsTxt);
        dom.printResultsBtn.addEventListener('click', () => window.print());
        dom.clearResultsBtn.addEventListener('click', clearResults);

        dom.helpBtn.addEventListener('click', () => dom.helpModal.classList.remove('hidden'));
        dom.closeHelpModalBtn.addEventListener('click', () => dom.helpModal.classList.add('hidden'));
        dom.okHelpModalBtn.addEventListener('click', () => dom.helpModal.classList.add('hidden'));

        window.addEventListener('click', e => {
            if (e.target === dom.editModal) dom.editModal.classList.add('hidden');
            if (e.target === dom.helpModal) dom.helpModal.classList.add('hidden');
        });
    }

    function initApp() {
        dom.topicsTextarea.value = '';
        dom.participantsTextarea.value = '';
        syncInputState('topics');
        syncInputState('participants');
        initEventListeners();
    }

    document.addEventListener('DOMContentLoaded', initApp);
})();