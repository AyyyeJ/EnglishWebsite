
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
const resultGuesses = document.getElementById("result-guesses");
const helpButton = document.getElementById("help-button");
const helpDialog = document.getElementById("help-dialog");
const closeHelp = document.getElementById("close-help");
const closeHelpBottom = document.getElementById("close-help-bottom");


// =========================
// Game Variables
// =========================

let vocabulary = [];
let wordleWords = [];
let vocabDictionary = new Set();
let allVocabDictionary = new Set();

let randomWord = "";
let currentGuess = "";

let currentRow = 0;
let gameOver = true;

let isAnimating = false;
let statistics = {
    gamesPlayed: 0,
    gamesWon: 0,
    gamesLost: 0,
    currentStreak: 0,
    bestStreak: 0,
    guessDistribution: [0, 0, 0, 0, 0, 0]
};

// =========================
// HTML Elements
// =========================

const board = document.getElementById("wordle-board");
const keyboard = document.getElementById("keyboard");
const message = document.getElementById("game-message");
const meaning = document.getElementById("word-meaning");
const restartButton = document.getElementById("restart-button");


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
        "../../dictionary_5_letters.json",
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

    vocabulary = await fetchWithProgress(
        "../../vista1_words.json",
        "Loading vocabulary"
    );

    wordleWords = [...new Set(
        vocabulary
            .map(word => word.english.trim().toLowerCase())
            .filter(word => /^[a-z]{5}$/.test(word))
    )];

    if (wordleWords.length === 0) {
        throw new Error("No five-letter words found.");
    }

    startGame();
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
    console.log(randomWord);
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
    gameOver = false;
    isAnimating = false;

    message.textContent = "";
    meaning.textContent = "";

    getRandomWord();
    createBoard();
    createKeyboard();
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
}


// =========================
// Delete Letter
// =========================

function deleteLetter() {

    currentGuess = currentGuess.slice(0, -1);

    updateBoard();
    message.textContent = "";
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
}




// =========================
// End Game
// =========================

async function endGame(won) {

    gameOver = true;

    const guessesUsed = won
        ? currentRow + 1
        : MAX_GUESSES;
        updateStatistics(won, guessesUsed);
    if (won) {

        resultIcon.textContent = "🎉";
        resultTitle.textContent = "Great job!";
        resultMessage.textContent = "You guessed the word!";

        message.textContent = "Great job!";

    } else {

        resultIcon.textContent = "💪";
        resultTitle.textContent = "Nice try!";
        resultMessage.textContent = "Try again next time!";

        message.textContent = "Game over!";
    }

    // Display answer
    resultWord.textContent = randomWord.toUpperCase();

    // Display number of guesses
    resultGuesses.textContent =
        `${guessesUsed}/${MAX_GUESSES}`;

    // Display Japanese translation
    showMeaning();

    // Give the player time to see the final row
    await sleep(500);

    // Open the popup
    resultPopup.showModal();
}


// =========================
// Show Japanese Meaning
// =========================

function showMeaning() {

    const matchingWords = vocabulary.filter(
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
        "wordleStatistics",
        JSON.stringify(statistics)
    );
}
function loadStatistics() {

    const savedStatistics =
        localStorage.getItem("wordleStatistics");

    if (savedStatistics !== null) {
        statistics = {
            ...statistics,
            ...JSON.parse(savedStatistics)
        };
    }
}

function updateStatistics(won, guessesUsed) {

    statistics.gamesPlayed++;

    if (won) {

        statistics.gamesWon++;
        statistics.currentStreak++;

        statistics.bestStreak = Math.max(
            statistics.bestStreak,
            statistics.currentStreak
        );

        statistics.guessDistribution[guessesUsed - 1]++;

    } else {

        statistics.gamesLost++;
        statistics.currentStreak = 0;

    }

    saveStatistics();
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
    if (helpDialog.open) return;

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
restartButton.addEventListener("click", startGame);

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

// =========================
// Initialization
// =========================

async function initializeGame() {
    try {
        loadStatistics();

        await loadDictionary();
        await loadVocabulary();

        checkFirstVisit();

    } catch (error) {
        message.textContent = "Could not load game files.";
        console.error(error);

    } finally {
        loadingScreen.hidden = true;
    }
}

initializeGame();
