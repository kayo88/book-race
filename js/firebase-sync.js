// Firebase real-time sync for multiplayer rooms

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBfyFmGyO7wWmPZDnhb2Eomn75cxpBWHjg",
  authDomain: "book-club-race.firebaseapp.com",
  databaseURL: "https://book-club-race-default-rtdb.firebaseio.com",
  projectId: "book-club-race",
  storageBucket: "book-club-race.firebasestorage.app",
  messagingSenderId: "269360658279",
  appId: "1:269360658279:web:27fe34872a072ebd7f21c2",
};

let db = null;
let roomRef = null;
let currentRoomCode = null;
let currentPlayerId = null;
let onRoomUpdate = null; // callback for UI updates

function initFirebase() {
  firebase.initializeApp(FIREBASE_CONFIG);
  db = firebase.database();
}

// Generate a 4-letter room code
function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O to avoid confusion
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

// Generate a unique player ID
function generatePlayerId() {
  return 'p_' + Math.random().toString(36).substr(2, 9);
}

// Create a new room
async function createRoom() {
  const code = generateRoomCode();
  currentRoomCode = code;
  currentPlayerId = generatePlayerId();

  roomRef = db.ref('rooms/' + code);

  await roomRef.set({
    code: code,
    createdAt: firebase.database.ServerValue.TIMESTAMP,
    host: currentPlayerId,
    state: 'selecting', // selecting | intro | racing | finished
    players: {},
    seed: null,
  });

  // Listen for changes
  listenToRoom();

  return code;
}

// Join an existing room
async function joinRoom(code) {
  code = code.toUpperCase().trim();
  currentRoomCode = code;
  currentPlayerId = generatePlayerId();

  roomRef = db.ref('rooms/' + code);

  // Check room exists
  const snapshot = await roomRef.once('value');
  if (!snapshot.exists()) {
    throw new Error('Room not found');
  }

  const room = snapshot.val();
  if (room.state !== 'selecting') {
    throw new Error('Race already started');
  }

  // Count current players
  const playerCount = room.players ? Object.keys(room.players).length : 0;
  if (playerCount >= 8) {
    throw new Error('Room is full');
  }

  // Listen for changes
  listenToRoom();

  return code;
}

// Select a character and submit book
async function selectCharacter(characterId, playerName, bookTitle) {
  if (!roomRef) return;

  // Check if character is already taken
  const snapshot = await roomRef.child('players').once('value');
  const players = snapshot.val() || {};

  for (const pid in players) {
    if (players[pid].characterId === characterId && pid !== currentPlayerId) {
      throw new Error('Character already taken');
    }
  }

  await roomRef.child('players/' + currentPlayerId).set({
    characterId: characterId,
    playerName: playerName,
    bookTitle: bookTitle,
    selectedAt: firebase.database.ServerValue.TIMESTAMP,
  });
}

// Deselect character
async function deselectCharacter() {
  if (!roomRef) return;
  await roomRef.child('players/' + currentPlayerId).remove();
}

// Start the race (host only)
async function startRace() {
  if (!roomRef) return;

  const seed = generateSeed();

  await roomRef.update({
    state: 'intro',
    seed: seed,
  });

  // After intro duration, switch to racing state
  setTimeout(async () => {
    await roomRef.update({ state: 'racing' });
  }, 6000); // 6 second intro
}

// Mark race as finished
async function finishRace(winnerId) {
  if (!roomRef) return;
  await roomRef.update({
    state: 'finished',
    winner: winnerId,
  });
}

// Listen for real-time room updates
function listenToRoom() {
  if (!roomRef) return;

  roomRef.on('value', (snapshot) => {
    const room = snapshot.val();
    if (room && onRoomUpdate) {
      onRoomUpdate(room);
    }
  });
}

// Set the callback for room updates
function setRoomUpdateCallback(callback) {
  onRoomUpdate = callback;
}

// Check if current player is host
function isHost(room) {
  return room.host === currentPlayerId;
}

// Get taken character IDs from room data
function getTakenCharacters(room) {
  const taken = {};
  if (room.players) {
    for (const pid in room.players) {
      taken[room.players[pid].characterId] = {
        playerName: room.players[pid].playerName,
        bookTitle: room.players[pid].bookTitle,
        playerId: pid,
      };
    }
  }
  return taken;
}

// Get player count
function getPlayerCount(room) {
  return room.players ? Object.keys(room.players).length : 0;
}

// Clean up on disconnect
function setupDisconnect() {
  if (roomRef && currentPlayerId) {
    roomRef.child('players/' + currentPlayerId).onDisconnect().remove();
  }
}
