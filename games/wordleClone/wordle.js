
// =========================
// Game Settings
// =========================

const WORD_LENGTH = 5;
const MAX_GUESSES = 6;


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
async function loadDictionary() {
    const response = await fetch("../../dictionary.json");

    if (!response.ok) {
        throw new Error("Could not load dictionary.");
    }

    const dictionary = await response.json();
    ///Checks size of total dictionary///
    /*allVocabDictionary = new Set(
        Object.keys(dictionary)
            .map(word => word.trim().toLowerCase())
    );
    console.log("Dictionary Size:", allVocabDictionary.size, "words");
    */
    vocabDictionary = new Set(
        Object.keys(dictionary)
            .map(word => word.trim().toLowerCase())
            .filter(word => /^[a-z]{5}$/.test(word))
    );

    //console.log("Dictionary loaded:", vocabDictionary.size, "words");
}
async function loadVocabulary() {

    try {
        const response = await fetch("../../vista1_words.json");

        if (!response.ok) {
            throw new Error("Could not load vocabulary.");
        }

        vocabulary = await response.json();

        // Get unique five-letter English words
        wordleWords = [...new Set(
            vocabulary
                .map(word => word.english.trim().toLowerCase())
                .filter(word => /^[a-z]{5}$/.test(word))
        )];

        if (wordleWords.length === 0) {
            throw new Error("No five-letter words found.");
        }

        startGame();

    } catch (error) {
        message.textContent = "Could not load the word list.";
        console.error(error);
    }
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

    if (wordleWords.length === 0) return;

    currentGuess = "";
    currentRow = 0;
    gameOver = false;

    message.textContent = "Guess the word!";
    meaning.textContent = "";

    getRandomWord();
    createBoard();
    createKeyboard();
}


// =========================
// Handle Keyboard Input
// =========================

function handleKey(key) {

    if (gameOver) return;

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

function submitGuess() {

    // Make sure the guess has five letters
    if (currentGuess.length !== WORD_LENGTH) {

        message.textContent = "Enter five letters!";
        return;
    }

    // Optional dictionary validation:
    //
    if (
        !vocabDictionary.has(currentGuess) &&
        !wordleWords.includes(currentGuess)
    ) {
        message.textContent = "Word not in dictionary!";
        return;
    }

    const results = checkGuess(currentGuess);

    // Apply colors to tiles and keyboard
    for (let col = 0; col < WORD_LENGTH; col++) {

        const tile = document.getElementById(
            `tile-${currentRow}-${col}`
        );

        tile.classList.remove("filled");
        tile.classList.add(results[col]);

        updateKeyboard(currentGuess[col], results[col]);
    }

    // Check if the player won
    if (currentGuess === randomWord) {

        endGame(true);
        return;
    }

    // Move to the next row
    currentRow++;
    currentGuess = "";

    // Check if the player ran out of guesses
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

function endGame(won) {

    gameOver = true;

    if (won) {

        message.textContent =
            `Great job! You got it in ${currentRow + 1} guesses!`;

    } else {

        message.textContent =
            `The word was ${randomWord.toUpperCase()}!`;
    }

    showMeaning();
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

    meaning.textContent =
        `${randomWord.toUpperCase()}：${definitions.join(" / ")}`;
}


// =========================
// Event Listeners
// =========================

// Physical keyboard
document.addEventListener("keydown", event => {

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


// Restart button
restartButton.addEventListener("click", startGame);


// =========================
// Initialization
// =========================

async function initializeGame() {
    try {
        await loadDictionary();
        await loadVocabulary();
    } catch (error) {
        message.textContent = "Could not load game files.";
        console.error(error);
    }
}

initializeGame();