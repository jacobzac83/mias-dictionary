// ==================== FIREBASE CONFIGURATION ====================
// Firebase configuration - Replace with your actual values from Firebase Console
const firebaseConfig = {
    apiKey: "AIzaSyA_FRwAtkuZYKtmPDpzvxmOP9OExxDZsEg",
    authDomain: "mias-dictionary.firebaseapp.com",
    projectId: "mias-dictionary",
    storageBucket: "mias-dictionary.firebasestorage.app",
    messagingSenderId: "401377972932",
    appId: "1:401377972932:web:d73b35d63a57504dd66f91"
};

// Initialize Firebase
if (typeof firebase !== 'undefined') {
    firebase.initializeApp(firebaseConfig);
    console.log('✅ Firebase initialized successfully!');
} else {
    console.error('❌ Firebase SDK not loaded!');
}

// ==================== DOM ELEMENTS ====================
const wordInput = document.getElementById('wordInput');
const searchBtn = document.getElementById('searchBtn');
const loading = document.getElementById('loading');
const error = document.getElementById('error');
const results = document.getElementById('results');
const suggestions = document.getElementById('suggestions');
const suggestionsContent = document.getElementById('suggestionsContent');

// Result elements
const wordTitle = document.getElementById('wordTitle');
const phonetic = document.getElementById('phonetic');
const meaningsContent = document.getElementById('meaningsContent');
const synonymsSection = document.getElementById('synonyms');
const synonymsContent = document.getElementById('synonymsContent');
const antonymsSection = document.getElementById('antonyms');
const antonymsContent = document.getElementById('antonymsContent');
const examplesSection = document.getElementById('examples');
const examplesContent = document.getElementById('examplesContent');

// Rate limiting variables
let debounceTimer = null;
let isSearching = false;

// Event listeners
searchBtn.addEventListener('click', searchWord);
wordInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        searchWord();
    }
});

async function searchWord() {
    // Prevent multiple simultaneous searches
    if (isSearching) {
        return;
    }

    const word = wordInput.value.trim().toLowerCase();

    // Input validation
    if (!word) {
        showError('Please enter a word');
        return;
    }

    // Length validation (max 50 characters)
    if (word.length > 50) {
        showError('Word is too long. Please enter a word with 50 characters or less');
        return;
    }

    // Character validation (only letters, hyphens, apostrophes, and spaces)
    const validPattern = /^[a-z\s\-']+$/;
    if (!validPattern.test(word)) {
        showError('Please enter only letters, hyphens, apostrophes, and spaces');
        return;
    }

    // Sanitize word (remove multiple spaces, trim)
    const sanitizedWord = word.replace(/\s+/g, ' ').trim();

    // Reset UI
    hideAll();
    loading.classList.remove('hidden');
    isSearching = true;

    try {
        // Fetch from Free Dictionary API (using sanitized word with 10s timeout)
        const response = await fetchWithTimeout(
            `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(sanitizedWord)}`,
            10000
        );

        if (!response.ok) {
            throw new Error('Word not found');
        }

        const data = await response.json();

        // Validate API response structure
        if (!data || !Array.isArray(data) || data.length === 0) {
            throw new Error('Invalid API response');
        }

        const wordData = data[0];
        if (!wordData || typeof wordData !== 'object') {
            throw new Error('Invalid word data');
        }

        if (!wordData.meanings || !Array.isArray(wordData.meanings) || wordData.meanings.length === 0) {
            throw new Error('No meanings found');
        }

        displayResults(wordData, sanitizedWord);

    } catch (err) {
        // Try to fetch spelling suggestions
        const suggestionsList = await fetchSpellingSuggestions(sanitizedWord);
        displaySuggestions(sanitizedWord, suggestionsList);
    } finally {
        loading.classList.add('hidden');
        isSearching = false;
    }
}

function displayResults(data, word) {
    // Validate input parameters
    if (!data || !word) {
        showError('Invalid data received');
        return;
    }

    // Display word and phonetic (with safe fallbacks)
    wordTitle.textContent = word.charAt(0).toUpperCase() + word.slice(1);
    phonetic.textContent = data.phonetic || (data.phonetics && data.phonetics[0]?.text) || '';

    // Collect all data
    const allSynonyms = new Set();
    const allAntonyms = new Set();
    const allExamples = [];

    // Display meanings
    meaningsContent.innerHTML = '';

    data.meanings.forEach(meaning => {
        // Validate meaning object
        if (!meaning || typeof meaning !== 'object') {
            return; // Skip invalid meaning
        }

        const partOfSpeech = sanitizeText(meaning.partOfSpeech) || 'unknown';

        if (!meaning.definitions || !Array.isArray(meaning.definitions)) {
            return; // Skip if no valid definitions
        }

        meaning.definitions.forEach(def => {
            // Validate definition object
            if (!def || typeof def !== 'object' || !def.definition) {
                return; // Skip invalid definition
            }

            const meaningDiv = document.createElement('div');
            meaningDiv.className = 'meaning-item';

            // Create part of speech element safely
            const posDiv = document.createElement('div');
            posDiv.className = 'part-of-speech';
            posDiv.textContent = partOfSpeech;

            // Create definition element safely
            const defDiv = document.createElement('div');
            defDiv.className = 'definition';
            defDiv.textContent = sanitizeText(def.definition);

            meaningDiv.appendChild(posDiv);
            meaningDiv.appendChild(defDiv);
            meaningsContent.appendChild(meaningDiv);

            // Collect synonyms (with validation)
            if (def.synonyms && Array.isArray(def.synonyms)) {
                def.synonyms.forEach(syn => {
                    if (syn && typeof syn === 'string') {
                        allSynonyms.add(sanitizeText(syn));
                    }
                });
            }

            // Collect antonyms (with validation)
            if (def.antonyms && Array.isArray(def.antonyms)) {
                def.antonyms.forEach(ant => {
                    if (ant && typeof ant === 'string') {
                        allAntonyms.add(sanitizeText(ant));
                    }
                });
            }

            // Collect examples (with validation)
            if (def.example && typeof def.example === 'string') {
                allExamples.push(sanitizeText(def.example));
            }
        });

        // Also check for synonyms/antonyms at meaning level
        if (meaning.synonyms && Array.isArray(meaning.synonyms)) {
            meaning.synonyms.forEach(syn => {
                if (syn && typeof syn === 'string') {
                    allSynonyms.add(sanitizeText(syn));
                }
            });
        }
        if (meaning.antonyms && Array.isArray(meaning.antonyms)) {
            meaning.antonyms.forEach(ant => {
                if (ant && typeof ant === 'string') {
                    allAntonyms.add(sanitizeText(ant));
                }
            });
        }
    });

    // Display synonyms
    if (allSynonyms.size > 0) {
        synonymsContent.innerHTML = '';
        Array.from(allSynonyms).slice(0, 15).forEach(synonym => {
            const tag = document.createElement('span');
            tag.className = 'word-tag';
            tag.textContent = synonym;
            tag.addEventListener('click', () => {
                wordInput.value = synonym;
                searchWord();
            });
            synonymsContent.appendChild(tag);
        });
        synonymsSection.classList.remove('hidden');
    } else {
        synonymsSection.classList.add('hidden');
    }

    // Display antonyms
    if (allAntonyms.size > 0) {
        antonymsContent.innerHTML = '';
        Array.from(allAntonyms).slice(0, 15).forEach(antonym => {
            const tag = document.createElement('span');
            tag.className = 'word-tag';
            tag.textContent = antonym;
            tag.addEventListener('click', () => {
                wordInput.value = antonym;
                searchWord();
            });
            antonymsContent.appendChild(tag);
        });
        antonymsSection.classList.remove('hidden');
    } else {
        antonymsSection.classList.add('hidden');
    }

    // Display examples
    if (allExamples.length > 0) {
        examplesContent.innerHTML = '';
        allExamples.slice(0, 5).forEach(example => {
            const exampleDiv = document.createElement('div');
            exampleDiv.className = 'example-item';
            exampleDiv.textContent = `"${example}"`;
            examplesContent.appendChild(exampleDiv);
        });
        examplesSection.classList.remove('hidden');
    } else {
        examplesSection.classList.add('hidden');
    }

    // Show results
    results.classList.remove('hidden');
}

function showError(message) {
    error.textContent = message;
    error.classList.remove('hidden');
    results.classList.add('hidden');
}

function hideAll() {
    error.classList.add('hidden');
    results.classList.add('hidden');
    loading.classList.add('hidden');
    suggestions.classList.add('hidden');
}

// Security helper function to sanitize text content
function sanitizeText(text) {
    if (!text || typeof text !== 'string') {
        return '';
    }
    // Remove any potential HTML/script tags and trim
    return text.replace(/<[^>]*>/g, '').trim();
}

// Fetch with timeout to prevent hanging requests
async function fetchWithTimeout(url, timeout = 10000) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
        const response = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);
        return response;
    } catch (error) {
        clearTimeout(timeoutId);
        if (error.name === 'AbortError') {
            throw new Error('Request timeout');
        }
        throw error;
    }
}

// Fetch spelling suggestions from Datamuse API
async function fetchSpellingSuggestions(word) {
    try {
        const response = await fetchWithTimeout(
            `https://api.datamuse.com/sug?s=${encodeURIComponent(word)}&max=5`,
            10000
        );

        if (!response.ok) {
            return [];
        }

        const data = await response.json();

        // Validate response
        if (!data || !Array.isArray(data)) {
            return [];
        }

        // Extract word suggestions and sanitize (with validation)
        return data.map(item => {
            // Validate item is an object with a word property
            if (!item || typeof item !== 'object' || !item.word || typeof item.word !== 'string') {
                return '';
            }
            return sanitizeText(item.word);
        }).filter(w => w);

    } catch (err) {
        console.error('Spell check error:', err);
        return [];
    }
}

// Display spelling suggestions
function displaySuggestions(originalWord, suggestionsList) {
    if (!suggestionsList || suggestionsList.length === 0) {
        // No suggestions available, just show error
        showError(`Sorry, we couldn't find the word "${originalWord}". Please check the spelling and try again.`);
        return;
    }

    // Clear previous suggestions
    suggestionsContent.innerHTML = '';

    // Create suggestion tags
    suggestionsList.forEach(suggestion => {
        const tag = document.createElement('span');
        tag.className = 'suggestion-tag';
        tag.textContent = suggestion;

        // Make suggestion clickable to search
        tag.addEventListener('click', () => {
            wordInput.value = suggestion;
            searchWord();
        });

        suggestionsContent.appendChild(tag);
    });

    // Show suggestions section
    suggestions.classList.remove('hidden');
}

// ==================== VISITOR COUNTER FUNCTIONALITY ====================

// Get visitor's country using IP geolocation
async function getVisitorCountry() {
    try {
        const response = await fetchWithTimeout('https://ipapi.co/json/', 10000);

        if (!response.ok) {
            throw new Error('Failed to fetch location');
        }

        const data = await response.json();

        // Validate response
        if (!data || typeof data !== 'object') {
            return 'Unknown';
        }

        // Get country name, fallback to country code, then Unknown
        const country = sanitizeText(data.country_name) ||
                       sanitizeText(data.country) ||
                       'Unknown';

        return country;

    } catch (error) {
        console.error('Error fetching country:', error);
        return 'Unknown';
    }
}

// Check if this is a new visitor (combining localStorage and sessionStorage)
function isNewVisitor() {
    // Check session storage (resets when browser tab closes)
    const sessionVisited = sessionStorage.getItem('visited');

    // Check local storage (persists across sessions)
    const localVisited = localStorage.getItem('visited');

    // If both are set, this is a returning visitor in the same session
    if (sessionVisited && localVisited) {
        return false;
    }

    // Mark as visited in both storages
    sessionStorage.setItem('visited', 'true');
    localStorage.setItem('visited', 'true');
    localStorage.setItem('lastVisit', new Date().toISOString());

    return true;
}

// Track visitor in Firebase
async function trackVisitor() {
    try {
        // Check if Firebase is initialized
        if (typeof firebase === 'undefined' || !firebase.apps.length) {
            console.warn('Firebase not initialized. Please configure Firebase in index.html');
            document.getElementById('countryList').innerHTML =
                '<div class="firebase-warning">⚠️ Firebase not configured. Please set up your Firebase project to enable visitor tracking.</div>';
            return;
        }

        const db = firebase.firestore();

        // Check if this is a new visitor
        const newVisitor = isNewVisitor();

        if (newVisitor) {
            // Get visitor's country
            const country = await getVisitorCountry();

            // Reference to the visitors collection
            const visitorRef = db.collection('visitors').doc('stats');

            // Use transaction to safely increment counter
            await db.runTransaction(async (transaction) => {
                const doc = await transaction.get(visitorRef);

                if (!doc.exists) {
                    // Initialize document if it doesn't exist
                    transaction.set(visitorRef, {
                        total: 1,
                        countries: {
                            [country]: 1
                        },
                        lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
                    });
                } else {
                    // Increment total visitors
                    const data = doc.data();
                    const newTotal = (data.total || 0) + 1;
                    const countries = data.countries || {};
                    const countryCount = (countries[country] || 0) + 1;

                    transaction.update(visitorRef, {
                        total: newTotal,
                        [`countries.${country}`]: countryCount,
                        lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
                    });
                }
            });

            console.log('Visitor tracked successfully');
        }

        // Load and display statistics
        await loadVisitorStats();

    } catch (error) {
        console.error('Error tracking visitor:', error);
        document.getElementById('countryList').innerHTML =
            '<div class="error-stats">Error loading statistics. Please check Firebase configuration.</div>';
    }
}

// Load and display visitor statistics
async function loadVisitorStats() {
    try {
        // Check if Firebase is initialized
        if (typeof firebase === 'undefined' || !firebase.apps.length) {
            return;
        }

        const db = firebase.firestore();
        const visitorRef = db.collection('visitors').doc('stats');

        // Get current stats
        const doc = await visitorRef.get();

        if (!doc.exists) {
            // No data yet
            document.getElementById('totalVisitors').textContent = '0';
            document.getElementById('countryCount').textContent = '0';
            document.getElementById('countryList').innerHTML =
                '<div class="no-stats">Be the first visitor!</div>';
            return;
        }

        const data = doc.data();
        const total = data.total || 0;
        const countries = data.countries || {};

        // Update summary stats
        document.getElementById('totalVisitors').textContent = total.toLocaleString();
        document.getElementById('countryCount').textContent = Object.keys(countries).length;

        // Sort countries by count (descending)
        const sortedCountries = Object.entries(countries)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 20); // Show top 20 countries

        // Display country list
        const countryListDiv = document.getElementById('countryList');
        countryListDiv.innerHTML = '';

        if (sortedCountries.length === 0) {
            countryListDiv.innerHTML = '<div class="no-stats">No country data yet</div>';
            return;
        }

        sortedCountries.forEach(([country, count]) => {
            const countryItem = document.createElement('div');
            countryItem.className = 'country-item';

            const countryName = document.createElement('span');
            countryName.className = 'country-name';
            countryName.textContent = sanitizeText(country);

            const countryBar = document.createElement('div');
            countryBar.className = 'country-bar';

            const countryBarFill = document.createElement('div');
            countryBarFill.className = 'country-bar-fill';
            const percentage = (count / total) * 100;
            countryBarFill.style.width = `${percentage}%`;

            const countryCountSpan = document.createElement('span');
            countryCountSpan.className = 'country-count';
            countryCountSpan.textContent = `${count} (${percentage.toFixed(1)}%)`;

            countryBar.appendChild(countryBarFill);
            countryItem.appendChild(countryName);
            countryItem.appendChild(countryBar);
            countryItem.appendChild(countryCountSpan);
            countryListDiv.appendChild(countryItem);
        });

    } catch (error) {
        console.error('Error loading stats:', error);
        document.getElementById('countryList').innerHTML =
            '<div class="error-stats">Error loading statistics</div>';
    }
}

// Initialize visitor tracking when page loads
document.addEventListener('DOMContentLoaded', () => {
    // Small delay to ensure Firebase is fully initialized
    setTimeout(() => {
        trackVisitor();
    }, 1000);
});
