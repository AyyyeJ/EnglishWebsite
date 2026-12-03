
// =========================
// Game Settings
// =========================

const WORD_LENGTH = 5;
const MAX_GUESSES = 6;
const loadingScreen = document.getElementById("loading-screen");
const loadingProgress = document.getElementById("loading-progress");
const loadingPercent = document.getElementById("loading-percent");
const loadingText = document.getElementById("loading-text");
const TILE_DELAY = 100;
const TILE_DELAY_CORRECT = 300;
const FADE_DURATION = 350;
const resultPopup = document.getElementById("result-popup");
const resultIcon = document.getElementById("result-icon");
const resultTitle = document.getElementById("result-title");
const resultMessage = document.getElementById("result-message");
const resultWord = document.getElementById("result-word");

const helpButton = document.getElementById("help-button");
const helpDialog = document.getElementById("help-dialog");
const closeHelp = document.getElementById("close-help");
const closeHelpBottom = document.getElementById("close-help-bottom");
const statsButton = document.getElementById("stats-button");
const statsDialog = document.getElementById("stats-dialog");
const closeStats = document.getElementById("close-stats");
const closeStatsBottom = document.getElementById("close-stats-bottom");



const modeDescription =
    document.getElementById("mode-description");

// =========================
// Game Variables
// =========================

let vocabulary1 = [];
let wordleWords = [];
let vocabDictionary = new Set();


let randomWord = "";
let currentGuess = "";
let gameMode = "daily";
let dailyDate = "";
let currentRow = 0;
let gameOver = true;
let submittedGuesses = [];
let isAnimating = false;
function createEmptyStatistics() {

    return {
        gamesPlayed: 0,
        gamesWon: 0,
        gamesLost: 0,
        currentStreak: 0,
        bestStreak: 0,
        guessDistribution: [0, 0, 0, 0, 0, 0],
        lastPlayedDate: "",
        lastWinDate: ""
    };
}

let dailyStatistics = createEmptyStatistics();
let unlimitedStatistics = createEmptyStatistics();

// =========================
// HTML Elements
// =========================

const board = document.getElementById("wordle-board");
const keyboard = document.getElementById("keyboard");
const message = document.getElementById("game-message");
const meaning = document.getElementById("word-meaning");
const restartButton = document.getElementById("restart-button");
const statsDailyButton =
    document.getElementById("stats-daily-button");

const statsUnlimitedButton =
    document.getElementById("stats-unlimited-button");


// =========================
// Load Vocabulary
// =========================

// =========================
// Load JSON with Progress
// =========================

async function fetchWithProgress(url, label) {

    loadingText.textContent = label;
    loadingProgress.style.width = "0%";
    loadingPercent.textContent = "0%";

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`Could not load ${url}`);
    }

    // Get the total file size in bytes
    const totalBytes = Number(
        response.headers.get("Content-Length")
    );

    // Compressed responses may report a different size
    // from the decoded data received by JavaScript.
    const encoding = response.headers.get("Content-Encoding");

    const canTrackProgress =
        totalBytes > 0 &&
        (!encoding || encoding === "identity");

    // Fallback if the file size is unavailable
    if (!canTrackProgress || !response.body) {

        loadingProgress.classList.add("indeterminate");
        loadingPercent.textContent = "";

        try {
            return await response.json();

        } finally {
            loadingProgress.classList.remove("indeterminate");
        }
    }

    const reader = response.body.getReader();

    let receivedBytes = 0;
    const chunks = [];

    // Download the file in chunks
    while (true) {

        const { done, value } = await reader.read();

        if (done) break;

        chunks.push(value);
        receivedBytes += value.length;

        // Calculate loading percentage
        const percent = Math.min(
            100,
            Math.round((receivedBytes / totalBytes) * 100)
        );

        loadingProgress.style.width = `${percent}%`;
        loadingPercent.textContent = `${percent}%`;
    }

    // Download finished
    loadingProgress.style.width = "100%";
    loadingPercent.textContent = "100%";

    loadingText.textContent = "Processing dictionary";

    // Combine the downloaded chunks and parse the JSON
    const blob = new Blob(chunks);
    const text = await blob.text();

    return JSON.parse(text);
}

async function loadDictionary() {

    const dictionary = await fetchWithProgress(
        "../../dictionaries/dictionary_5_letters.json",
        "Loading dictionary"
    );

    vocabDictionary = new Set(
        Object.keys(dictionary)
            .map(word => word.trim().toLowerCase())
    );

    console.log(
        "Dictionary loaded:",
        vocabDictionary.size,
        "words"
    );
}

async function loadVocabulary() {

    vocabulary1 = await fetchWithProgress(
        "../../dictionaries/vista1_words.json",
        "Loading vocabulary"
    );

    wordleWords = [...new Set(
        vocabulary1
            .map(word => word.english.trim().toLowerCase())
            .filter(word => /^[a-z]{5}$/.test(word))
    )];

    if (wordleWords.length === 0) {
        throw new Error("No five-letter words found.");
    }
        console.log(
        "Vista 1 loaded:",
        vocabulary1.length,
        "words"
    );
        console.log(
        "Possible words loaded:",
        wordleWords.length,
        "words"
    );
}

// =========================
// Animation Delay
// =========================

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// =========================
// Select Random Word
// =========================

function getRandomWord() {

    // Avoid repeating the previous answer
    const availableWords = wordleWords.filter(
        word => word !== randomWord
    );

    const pool = availableWords.length > 0
        ? availableWords
        : wordleWords;

    randomWord = pool[
        Math.floor(Math.random() * pool.length)
    ];

    // Uncomment for testing:
    //console.log(randomWord);
}
// =========================
// Daily Challenge
// =========================

function getTodayDate() {

    const formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Tokyo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    });

    const parts = formatter.formatToParts(new Date());

    const year = parts.find(p => p.type === "year").value;
    const month = parts.find(p => p.type === "month").value;
    const day = parts.find(p => p.type === "day").value;

    return `${year}-${month}-${day}`;
}

function getPreviousDate(date = getTodayDate()) {

    const previousDate = new Date(
        `${date}T00:00:00Z`
    );

    previousDate.setUTCDate(
        previousDate.getUTCDate() - 1
    );

    return previousDate.toISOString().slice(0, 10);
}

function getDailyWord(date = getTodayDate()) {

    // Convert the date into a numerical seed
    let seed = 2166136261;

    for (let i = 0; i < date.length; i++) {
        seed ^= date.charCodeAt(i);
        seed = Math.imul(seed, 16777619);
    }

    // Mix the seed to improve randomness
    seed ^= seed >>> 16;
    seed = Math.imul(seed, 0x85ebca6b);
    seed ^= seed >>> 13;
    seed = Math.imul(seed, 0xc2b2ae35);
    seed ^= seed >>> 16;

    // Convert to an unsigned integer
    seed = seed >>> 0;

    // Keep the vocabulary order consistent
    const sortedWords = [...wordleWords].sort();

    // Select the daily word
    const index = seed % sortedWords.length;

    return sortedWords[index];
}

// =========================
// Game Mode Selection
// =========================

function updateModeDisplay() {

    if (gameMode === "daily") {

        modeDescription.textContent = "Daily Challenge";

    } else {

        modeDescription.textContent = "Unlimited Practice";
    }
}
function determineGameMode() {

    if (hasCompletedDailyChallenge()) {

        gameMode = "unlimited";

    } else {

        gameMode = "daily";
    }

    dailyDate = getTodayDate();

    updateModeDisplay();
}

// =========================
// Create Game Board
// =========================

function createBoard() {

    board.innerHTML = "";

    for (let row = 0; row < MAX_GUESSES; row++) {

        for (let col = 0; col < WORD_LENGTH; col++) {

            const tile = document.createElement("div");

            tile.classList.add("tile");
            tile.id = `tile-${row}-${col}`;

            board.appendChild(tile);
        }
    }
}


// =========================
// Create Keyboard
// =========================

function createKeyboard() {

    keyboard.innerHTML = "";

    const keyboardRows = [
        "QWERTYUIOP".split(""),
        "ASDFGHJKL".split(""),
        ["Enter", ..."ZXCVBNM".split(""), "Backspace"]
    ];

    keyboardRows.forEach(keys => {

        const row = document.createElement("div");
        row.classList.add("keyboard-row");

        keys.forEach(key => {

            const button = document.createElement("button");

            button.classList.add("key");
            button.dataset.key = key;
            button.type = "button";

            if (key === "Enter") {
                button.textContent = "ENTER";
                button.classList.add("wide");

            } else if (key === "Backspace") {
                button.textContent = "⌫";
                button.classList.add("wide");
                button.setAttribute("aria-label", "Delete letter");

            } else {
                button.textContent = key;
            }

            button.addEventListener("click", () => {
                handleKey(key);
            });

            row.appendChild(button);
        });

        keyboard.appendChild(row);
    });
}


// =========================
// Start / Restart Game
// =========================

function startGame() {

    if (wordleWords.length === 0 || isAnimating) return;

    // Close the results popup
    if (resultPopup.open) {
        resultPopup.close();
    }

    currentGuess = "";
    currentRow = 0;
    submittedGuesses = [];
    gameOver = false;
    isAnimating = false;

    message.textContent = "";
    meaning.textContent = "";

    if (gameMode === "daily") {

        randomWord = getDailyWord(dailyDate);

    } else {

        getRandomWord();
    }

    updateModeDisplay();
    createBoard();
    createKeyboard();
    saveGame();
}
function playAgain() {

    if (isAnimating || !gameOver) return;

    if (resultPopup.open) {

        resultPopup.close();
    }

    determineGameMode();

    // Resume an unfinished game if one exists
    if (!loadGame()) {

        startGame();
    }
}
// =========================
// Handle Keyboard Input
// =========================

function handleKey(key) {

    if (gameOver || isAnimating) return;

    if (key === "Enter") {
        submitGuess();

    } else if (key === "Backspace") {
        deleteLetter();

    } else if (/^[a-zA-Z]$/.test(key)) {
        addLetter(key.toLowerCase());
    }
}


// =========================
// Add Letter
// =========================

function addLetter(letter) {

    if (currentGuess.length >= WORD_LENGTH) return;

    currentGuess += letter;

    updateBoard();
    message.textContent = "";

    // Animate the newly filled tile
    const tile = document.getElementById(
        `tile-${currentRow}-${currentGuess.length - 1}`
    );

    tile.classList.remove("bounce");
    void tile.offsetWidth;
    tile.classList.add("bounce");

    saveGame();
}


// =========================
// Delete Letter
// =========================

function deleteLetter() {

    currentGuess = currentGuess.slice(0, -1);

    updateBoard();
    message.textContent = "";

    saveGame();
}


// =========================
// Update Current Row
// =========================

function updateBoard() {

    for (let col = 0; col < WORD_LENGTH; col++) {

        const tile = document.getElementById(
            `tile-${currentRow}-${col}`
        );

        const letter = currentGuess[col] || "";

        tile.textContent = letter.toUpperCase();
        tile.classList.toggle("filled", letter !== "");
    }
}

// =========================
// Shake Current Row
// =========================

function shakeRow() {

    for (let col = 0; col < WORD_LENGTH; col++) {

        const tile = document.getElementById(
            `tile-${currentRow}-${col}`
        );

        tile.classList.remove("shake");

        // Allow the animation to restart
        void tile.offsetWidth;

        tile.classList.add("shake");
    }
}

// =========================
// Check Guess
// =========================

function checkGuess(guess) {

    const results = Array(WORD_LENGTH).fill("absent");
    const answerLetters = randomWord.split("");

    // First pass: Check correct positions (green)
    for (let i = 0; i < WORD_LENGTH; i++) {

        if (guess[i] === answerLetters[i]) {

            results[i] = "correct";

            // Mark this answer letter as used
            answerLetters[i] = null;
        }
    }

    // Second pass: Check wrong positions (yellow)
    for (let i = 0; i < WORD_LENGTH; i++) {

        if (results[i] === "correct") continue;

        const letterIndex = answerLetters.indexOf(guess[i]);

        if (letterIndex !== -1) {

            results[i] = "present";

            // Prevent duplicate letter matches
            answerLetters[letterIndex] = null;
        }
    }

    return results;
}


// =========================
// Update Keyboard Colors
// =========================

function updateKeyboard(letter, result) {

    const key = keyboard.querySelector(
        `[data-key="${letter.toUpperCase()}"]`
    );

    if (!key) return;

    // Green has priority over yellow.
    // Yellow has priority over gray.

    if (key.classList.contains("correct")) return;

    if (
        key.classList.contains("present") &&
        result === "absent"
    ) return;

    key.classList.remove("correct", "present", "absent");
    key.classList.add(result);
}

// =========================
// Restore Saved Board
// =========================

function restoreBoard() {

    submittedGuesses.forEach((guess, row) => {

        const results = checkGuess(guess);

        for (let col = 0; col < WORD_LENGTH; col++) {

            const tile = document.getElementById(
                `tile-${row}-${col}`
            );

            // Restore the letter
            tile.textContent = guess[col].toUpperCase();

            // Restore the tile color
            tile.classList.add(results[col]);

            // Restore the keyboard color
            updateKeyboard(guess[col], results[col]);
        }
    });

    // Restore any unfinished guess
    updateBoard();

    message.textContent =
        `${MAX_GUESSES - currentRow} guesses remaining!`;
}

// =========================
// Submit Guess
// =========================

async function submitGuess() {

    if (gameOver || isAnimating) return;

    // Check word length
    if (currentGuess.length !== WORD_LENGTH) {

        message.textContent = "Enter five letters!";
        shakeRow();
        return;
    }

    // Check dictionary
    if (
        !vocabDictionary.has(currentGuess) &&
        !wordleWords.includes(currentGuess)
    ) {
        message.textContent = "Word not in dictionary!";
        shakeRow();
        return;
    }

    // Disable input during animation
    isAnimating = true;
    message.textContent = "";

    const results = checkGuess(currentGuess);

    // Reveal each tile individually
    for (let col = 0; col < WORD_LENGTH; col++) {

        const tile = document.getElementById(
            `tile-${currentRow}-${col}`
        );

        tile.classList.remove("filled", "shake");
        tile.classList.add(results[col]);

        updateKeyboard(currentGuess[col], results[col]);

        // Wait before revealing the next tile
        if (col < WORD_LENGTH - 1) {
            if (currentGuess === randomWord) {
                await sleep(TILE_DELAY_CORRECT);
            }
            else {
                await sleep(TILE_DELAY);
            }
        }
    }

    // Wait for the final tile to finish fading
    await sleep(FADE_DURATION);
    isAnimating = false;
    // Remember the submitted word
    submittedGuesses.push(currentGuess);

    // Check if the player won
    if (currentGuess === randomWord) {

        endGame(true);
        return;
    }

    // Move to the next row
    currentRow++;
    currentGuess = "";

    // Check if the player lost
    if (currentRow >= MAX_GUESSES) {

        endGame(false);
        return;
    }

    message.textContent =
        `${MAX_GUESSES - currentRow} guesses remaining!`;
    saveGame();
}




// =========================
// End Game
// =========================

async function endGame(won) {

    gameOver = true;

    const guessesUsed = won
        ? currentRow + 1
        : MAX_GUESSES;
    if (won) {

        resultIcon.textContent = "🎉";
        resultTitle.textContent = "Great job!";
        resultMessage.textContent = "You guessed the word!";

        if (guessesUsed <= 2) {
            message.textContent = "Amazing!";
        } else if (guessesUsed <= 4) {
            message.textContent = "Great job!";
        } else {
            message.textContent = "Phew! ";
        }

    } else {

        resultIcon.textContent = "💪";
        resultTitle.textContent = "Nice try!";
        resultMessage.textContent = "Try again next time!";

        message.textContent = "Game over!";
    }
    updateStatistics(won, guessesUsed);

    // Mark the daily challenge as completed
    if (gameMode === "daily") {

        completeDailyChallenge();
    }

    clearSavedGame();
    // Display answer
    resultWord.textContent = randomWord.toUpperCase();

    // Display updated player statistics
    displayStatistics("result-", won ? guessesUsed : null);

    // Display Japanese translation
    showMeaning();

    // Give the player time to see the final row
    await sleep(500);

    // Open the popup
    resultPopup.showModal();
}
function getSaveKey() {

    return gameMode === "daily"
        ? "wordleDailyGame"
        : "wordleUnlimitedGame";
}
function saveGame() {

    const savedGame = {
        gameMode: gameMode,
        date: dailyDate,
        randomWord: randomWord,
        submittedGuesses: submittedGuesses,
        currentGuess: currentGuess,
        currentRow: currentRow
    };

    localStorage.setItem(
        getSaveKey(),
        JSON.stringify(savedGame)
    );
}
function loadGame() {

    const savedGame = localStorage.getItem(getSaveKey());

    if (savedGame === null) return false;

    try {

        const data = JSON.parse(savedGame);
        // Make sure the saved game matches the current mode
        if (data.gameMode !== gameMode) {

            clearSavedGame();
            return false;
        }

        // Do not restore an outdated daily challenge
        if (
            gameMode === "daily" &&
            data.date !== dailyDate
        ) {

            clearSavedGame();
            return false;
        }
        // Check that the saved game is still valid
        if (
            !wordleWords.includes(data.randomWord) ||
            !Array.isArray(data.submittedGuesses) ||
            !data.submittedGuesses.every(
                guess => typeof guess === "string" &&
                    /^[a-z]{5}$/.test(guess)
            ) ||
            data.submittedGuesses.length >= MAX_GUESSES ||
            data.submittedGuesses.includes(data.randomWord) ||
            typeof data.currentGuess !== "string" ||
            !/^[a-z]{0,5}$/.test(data.currentGuess)
        ) {
            clearSavedGame();
            return false;
        }

        // Restore game variables
        randomWord = data.randomWord;
        submittedGuesses = data.submittedGuesses;
        currentGuess = data.currentGuess;
        currentRow = submittedGuesses.length;

        gameOver = false;
        isAnimating = false;
        message.textContent = "";
        meaning.textContent = "";

        // Recreate the game
        createBoard();
        createKeyboard();
        restoreBoard();
        updateModeDisplay();

        return true;

    } catch (error) {

        console.error("Could not restore game:", error);

        clearSavedGame();
        return false;
    }
}
function clearSavedGame() {

    localStorage.removeItem(getSaveKey());

}
// =========================
// Show Japanese Meaning
// =========================

function showMeaning() {

    const matchingWords = vocabulary1.filter(
        word => word.english.trim().toLowerCase() === randomWord
    );

    const definitions = [...new Set(
        matchingWords.map(word =>
            `${word.japanese} (${word.partOfSpeech})`
        )
    )];

    meaning.textContent = definitions.join(" / ");
}

// =========================
// Local storage
// =========================
function checkFirstVisit() {

    const hasSeenHelp = localStorage.getItem("wordleHelpSeen");

    if (hasSeenHelp === null) {
        helpDialog.showModal();
    }
}

function saveStatistics() {

    localStorage.setItem(
        "wordleDailyStatistics",
        JSON.stringify(dailyStatistics)
    );

    localStorage.setItem(
        "wordleUnlimitedStatistics",
        JSON.stringify(unlimitedStatistics)
    );
}
function loadStatistics() {

    const savedDaily = localStorage.getItem(
        "wordleDailyStatistics"
    );

    const savedUnlimited = localStorage.getItem(
        "wordleUnlimitedStatistics"
    );

    const oldStatistics = localStorage.getItem(
        "wordleStatistics"
    );

    if (savedDaily !== null) {

        dailyStatistics = {
            ...createEmptyStatistics(),
            ...JSON.parse(savedDaily)
        };
    }

    if (savedUnlimited !== null) {

        unlimitedStatistics = {
            ...createEmptyStatistics(),
            ...JSON.parse(savedUnlimited)
        };

    } else if (oldStatistics !== null) {

        // Preserve statistics from the previous version
        unlimitedStatistics = {
            ...createEmptyStatistics(),
            ...JSON.parse(oldStatistics)
        };
    }

    saveStatistics();
}

function updateStatistics(won, guessesUsed) {

    const statistics = getStatistics();

    // Prevent counting the same daily game twice
    if (
        gameMode === "daily" &&
        statistics.lastPlayedDate === dailyDate
    ) {
        return;
    }

    statistics.gamesPlayed++;

    if (won) {

        statistics.gamesWon++;

        if (gameMode === "daily") {

            const yesterday = getPreviousDate(dailyDate);

            if (statistics.lastWinDate === yesterday) {

                statistics.currentStreak++;

            } else {

                statistics.currentStreak = 1;
            }

            statistics.lastWinDate = dailyDate;

        } else {

            statistics.currentStreak++;
        }

        statistics.bestStreak = Math.max(
            statistics.bestStreak,
            statistics.currentStreak
        );

        statistics.guessDistribution[guessesUsed - 1]++;

    } else {

        statistics.gamesLost++;
        statistics.currentStreak = 0;
    }

    if (gameMode === "daily") {

        statistics.lastPlayedDate = dailyDate;
    }

    saveStatistics();
}

function checkDailyStreak() {

    const today = getTodayDate();
    const yesterday = getPreviousDate(today);

    if (
        dailyStatistics.lastWinDate !== today &&
        dailyStatistics.lastWinDate !== yesterday
    ) {

        dailyStatistics.currentStreak = 0;

        saveStatistics();
    }
}

function completeDailyChallenge() {

    localStorage.setItem(
        "wordleDailyCompleted",
        dailyDate
    );
}

function hasCompletedDailyChallenge() {

    return localStorage.getItem("wordleDailyCompleted")
        === getTodayDate();
}
function getStatistics(mode = gameMode) {

    return mode === "daily"
        ? dailyStatistics
        : unlimitedStatistics;
}
// =========================
// Display Statistics
// =========================

function displayStatistics(
    prefix = "",
    highlightedGuess = null,
    mode = gameMode
) {

    const statistics = getStatistics(mode);

    const winRate = statistics.gamesPlayed > 0
        ? Math.round(
            (statistics.gamesWon / statistics.gamesPlayed) * 100
        )
        : 0;

    document.getElementById(`${prefix}stats-played`)
        .textContent = statistics.gamesPlayed;

    document.getElementById(`${prefix}stats-win-rate`)
        .textContent = `${winRate}%`;

    document.getElementById(`${prefix}stats-streak`)
        .textContent = statistics.currentStreak;

    document.getElementById(`${prefix}stats-best-streak`)
        .textContent = statistics.bestStreak;

    createDistributionChart(
        prefix,
        highlightedGuess,
        mode
    );
}
function createDistributionChart(
    prefix = "",
    highlightedGuess = null,
    mode = gameMode
) {

    const statistics = getStatistics(mode);

    const container = document.getElementById(
        `${prefix}guess-distribution`
    );

    container.innerHTML = "";

    const maxWins = Math.max(
        ...statistics.guessDistribution,
        1
    );

    statistics.guessDistribution.forEach((count, index) => {

        const row = document.createElement("div");
        row.classList.add("distribution-row");

        const label = document.createElement("span");
        label.classList.add("distribution-label");
        label.textContent = index + 1;

        const track = document.createElement("div");
        track.classList.add("distribution-track");

        const bar = document.createElement("div");
        bar.classList.add("distribution-bar");

        const percentage = (count / maxWins) * 100;

        bar.style.width = `${percentage}%`;
        bar.textContent = count;

        // Set bar colors
        if (count === 0) {
            bar.classList.add("empty");

        } else if (prefix === "result-") {

            if (index + 1 === highlightedGuess) {
                bar.classList.add("highlight");
            } else {
                bar.classList.add("normal");
            }
        }

        track.appendChild(bar);

        row.appendChild(label);
        row.appendChild(track);

        container.appendChild(row);
    });
}
function selectStatisticsMode(mode) {

    checkDailyStreak();

    statsDailyButton.classList.toggle(
        "active",
        mode === "daily"
    );

    statsUnlimitedButton.classList.toggle(
        "active",
        mode === "unlimited"
    );

    displayStatistics("", null, mode);
}
// =========================
// Event Listeners
// =========================
// Check if its the first time to see the page.
helpDialog.addEventListener("close", () => {
    localStorage.setItem("wordleHelpSeen", "true");
});

// Physical keyboard
document.addEventListener("keydown", event => {
    if (helpDialog.open || statsDialog.open) return;

    if (gameOver || isAnimating || resultPopup.open) return;

    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (
        event.key === "Enter" ||
        event.key === "Backspace" ||
        /^[a-zA-Z]$/.test(event.key)
    ) {
        event.preventDefault();
        handleKey(event.key);
    }
});
resultPopup.addEventListener("cancel", event => {
    event.preventDefault();
});

// Restart button
restartButton.addEventListener("click", playAgain);

// Help button
helpButton.addEventListener("click", () => {
    helpDialog.showModal();
});

closeHelp.addEventListener("click", () => {
    helpDialog.close();
});

closeHelpBottom.addEventListener("click", () => {
    helpDialog.close();
});
// Statistics Button
statsButton.addEventListener("click", () => {

    selectStatisticsMode(gameMode);

    statsDialog.showModal();
});

closeStats.addEventListener("click", () => {
    statsDialog.close();
});

closeStatsBottom.addEventListener("click", () => {
    statsDialog.close();
});
statsDailyButton.addEventListener("click", () => {

    selectStatisticsMode("daily");
});

statsUnlimitedButton.addEventListener("click", () => {

    selectStatisticsMode("unlimited");
});
// =========================
// Initialization
// =========================

async function initializeGame() {

    try {

        loadStatistics();
        checkDailyStreak();

        await loadDictionary();
        await loadVocabulary();

        // Determine which game mode to load
        determineGameMode();

        // Restore or create a game
        if (!loadGame()) {

            startGame();
        }

        checkFirstVisit();

    } catch (error) {

        message.textContent = "Could not load game files.";
        console.error(error);

    } finally {

        loadingScreen.hidden = true;
    }
}


initializeGame();
