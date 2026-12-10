const BOARD_SIZE = 15;
const TRACK_LENGTH = 52;
const HOME_LENGTH = 5;
const FINISH_STEP = TRACK_LENGTH + HOME_LENGTH;

const MAIN_TRACK = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0]
];

const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const GOAL_SLOTS = {
  red: [
    [6.96, 6.24],
    [7.24, 6.24],
    [6.96, 6.50],
    [7.24, 6.50]
  ],
  green: [
    [6.24, 6.96],
    [6.24, 7.24],
    [6.50, 6.96],
    [6.50, 7.24]
  ],
  yellow: [
    [6.96, 7.64],
    [7.24, 7.64],
    [6.96, 7.90],
    [7.24, 7.90]
  ],
  blue: [
    [7.64, 6.96],
    [7.64, 7.24],
    [7.90, 6.96],
    [7.90, 7.24]
  ]
};

const PLAYERS_CONFIG = [
  {
    id: "red",
    defaultName: "Vermelho",
    colorHex: "#ff2e63",
    startIndex: 0,
    yardCells: [[2, 2], [2, 3], [3, 2], [3, 3]],
    homeLane: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]]
  },
  {
    id: "green",
    defaultName: "Verde",
    colorHex: "#00e676",
    startIndex: 13,
    yardCells: [[2, 11], [2, 12], [3, 11], [3, 12]],
    homeLane: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]]
  },
  {
    id: "yellow",
    defaultName: "Amarelo",
    colorHex: "#ffd600",
    startIndex: 26,
    yardCells: [[11, 11], [11, 12], [12, 11], [12, 12]],
    homeLane: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]]
  },
  {
    id: "blue",
    defaultName: "Azul",
    colorHex: "#00b0ff",
    startIndex: 39,
    yardCells: [[11, 2], [11, 3], [12, 2], [12, 3]],
    homeLane: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]
  }
];

const FACE_ROTATIONS = {
  1: { x: -12, y: 14 },
  2: { x: -12, y: -76 },
  3: { x: -102, y: 14 },
  4: { x: 78, y: 14 },
  5: { x: -12, y: 104 },
  6: { x: -12, y: 194 }
};

const boardEl = document.getElementById("board");
const gridLayerEl = document.getElementById("gridLayer");
const tokensLayerEl = document.getElementById("tokensLayer");
const boardDiceLayerEl = document.getElementById("boardDiceLayer");
const diceDockEl = document.getElementById("diceDock");
const diceEl = document.getElementById("dice");
const diceCubeEl = document.getElementById("diceCube");
const rollBtn = document.getElementById("rollBtn");
const restartBtn = document.getElementById("restartBtn");
const gameModeSelect = document.getElementById("gameMode");
const playerColorSelect = document.getElementById("playerColor");
const colorSlotBadgeEl = document.getElementById("colorSlotBadge");
const colorSlotTextEl = document.getElementById("colorSlotText");
const currentPlayerNameEl = document.getElementById("currentPlayerName");
const turnCardEl = document.getElementById("turnCard");
const statusMsgEl = document.getElementById("statusMsg");
const emojiButtons = Array.from(document.querySelectorAll(".emoji-btn"));

let activePlayers = [];
let tokens = [];
let tokenElements = new Map();
let basePctElements = new Map();
let baseEmojiElements = new Map();
let reactionTimeoutsByColor = new Map();
let exitMissStreakByPlayer = new Map();
let currentPlayerIdx = 0;
let diceValue = null;
let phase = "ROLL";
let actionTimeout = null;
let diceAnimFrame = null;
let movingTokenId = null;

// Estado de arrastar/jogar o dado com o dedo
let isDraggingDice = false;
let dragStartX = 0;
let dragStartY = 0;
let dragCurrentX = 0;
let dragCurrentY = 0;
let dragStartTime = 0;
let diceOnBoard = false;

function getHumanPlayerColorId() {
  const human = activePlayers.find((p) => !p.isBot);
  return human ? human.id : playerColorSelect.value;
}

function clearColorReaction(colorId) {
  const existingTimer = reactionTimeoutsByColor.get(colorId);
  if (existingTimer) {
    clearTimeout(existingTimer);
    reactionTimeoutsByColor.delete(colorId);
  }
  const badge = baseEmojiElements.get(colorId);
  if (badge) {
    badge.classList.remove("is-visible");
    badge.textContent = "";
  }
}

function clearAllReactions() {
  ["red", "green", "yellow", "blue"].forEach((colorId) => clearColorReaction(colorId));
  emojiButtons.forEach((btn) => btn.classList.remove("is-active"));
}

function showEmojiInBase(colorId, emoji, durationMs = 3600) {
  const badge = baseEmojiElements.get(colorId);
  if (!badge) return;

  const existingTimer = reactionTimeoutsByColor.get(colorId);
  if (existingTimer) {
    clearTimeout(existingTimer);
  }

  badge.textContent = emoji;
  badge.classList.add("is-visible");

  const timer = setTimeout(() => {
    clearColorReaction(colorId);
    if (colorId === getHumanPlayerColorId()) {
      emojiButtons.forEach((btn) => btn.classList.remove("is-active"));
    }
  }, durationMs);

  reactionTimeoutsByColor.set(colorId, timer);
}

function handleHumanEmojiClick(emoji, btnEl) {
  const myColorId = getHumanPlayerColorId();
  emojiButtons.forEach((btn) => btn.classList.remove("is-active"));
  if (btnEl) btnEl.classList.add("is-active");
  showEmojiInBase(myColorId, emoji, 3800);
}

function triggerBotCaptureReactions(botPlayer) {
  if (!botPlayer || !botPlayer.isBot) return;

  const botTaunts = ["😉", "😄", "😊"];
  const botEmoji = botTaunts[Math.floor(Math.random() * botTaunts.length)];
  setTimeout(() => {
    showEmojiInBase(botPlayer.id, botEmoji, 3600);
  }, 180);
}

function triggerHumanCaptureReactions(humanPlayer, capturedPlayers) {
  if (!humanPlayer || humanPlayer.isBot) return;

  const victimBot = capturedPlayers.find((p) => p.isBot);
  if (victimBot) {
    const botSad = ["😞", "😭", "😮", "😤"];
    const emoji = botSad[Math.floor(Math.random() * botSad.length)];
    setTimeout(() => {
      showEmojiInBase(victimBot.id, emoji, 3800);
    }, 220);
  }
}

function clearTimers() {
  if (actionTimeout) {
    clearTimeout(actionTimeout);
    actionTimeout = null;
  }
  if (diceAnimFrame) {
    cancelAnimationFrame(diceAnimFrame);
    diceAnimFrame = null;
  }
}

function returnDiceToDock() {
  if (diceEl.parentElement !== diceDockEl) {
    diceDockEl.appendChild(diceEl);
  }
  diceEl.style.position = "";
  diceEl.style.left = "";
  diceEl.style.top = "";
  diceEl.style.transform = "";
  diceEl.classList.remove("is-airborne");
  boardEl.classList.remove("dice-drop-target");
  diceOnBoard = false;
}

function setDiceFaceImmediate(face) {
  diceCubeEl.className = `dice-cube show-${face}`;
  diceCubeEl.style.transform = "";
}

function syncDiceColorToPlayer(player) {
  if (!player) return;
  document.documentElement.style.setProperty("--dice-accent", player.colorHex);
}

function getGlobalTrackIndex(player, progress) {
  if (progress < 0 || progress >= TRACK_LENGTH) return null;
  return (player.startIndex + progress) % TRACK_LENGTH;
}

function getTokenCoords(player, token) {
  if (token.progress === -1) return player.yardCells[token.index];
  if (token.progress < TRACK_LENGTH) {
    return MAIN_TRACK[getGlobalTrackIndex(player, token.progress)];
  }
  if (token.progress < FINISH_STEP) {
    return player.homeLane[token.progress - TRACK_LENGTH];
  }
  const slots = GOAL_SLOTS[player.id] || [[7.11, 7.11]];
  return slots[token.index % slots.length];
}

function canTokenMove(token, roll) {
  if (token.progress === FINISH_STEP) return false;
  if (token.progress === -1) return roll === 6;
  return token.progress + roll <= FINISH_STEP;
}

function willCaptureAt(player, nextProgress) {
  if (nextProgress < 0 || nextProgress >= TRACK_LENGTH) return false;
  const targetGlobalIdx = getGlobalTrackIndex(player, nextProgress);
  if (SAFE_INDICES.has(targetGlobalIdx)) return false;

  return tokens.some((other) => {
    if (other.playerId === player.id) return false;
    if (other.progress < 0 || other.progress >= TRACK_LENGTH) return false;
    const otherPlayer = activePlayers.find((p) => p.id === other.playerId);
    return getGlobalTrackIndex(otherPlayer, other.progress) === targetGlobalIdx;
  });
}

function scoreBotMove(player, token, roll) {
  const myTokens = tokens.filter((t) => t.playerId === player.id);
  const activeOnBoard = myTokens.filter((t) => t.progress >= 0 && t.progress < FINISH_STEP);
  const minActiveProgress = activeOnBoard.length
    ? Math.min(...activeOnBoard.map((t) => t.progress))
    : 0;

  const nextProgress = token.progress === -1 && roll === 6 ? 0 : token.progress + roll;
  let score = Math.random() * 18;

  if (nextProgress === FINISH_STEP) score += 130;
  if (willCaptureAt(player, nextProgress)) score += 110;

  if (token.progress === -1 && roll === 6) {
    if (activeOnBoard.length === 0) {
      score += 95;
    } else if (activeOnBoard.length < 3) {
      score += 105;
    } else {
      score += 45;
    }
  }

  if (nextProgress >= 0 && nextProgress < TRACK_LENGTH) {
    const gIdx = getGlobalTrackIndex(player, nextProgress);
    if (SAFE_INDICES.has(gIdx)) score += 32;
  }

  if (nextProgress >= TRACK_LENGTH && token.progress < TRACK_LENGTH) {
    score += 55;
  } else if (nextProgress >= TRACK_LENGTH) {
    score += 38;
  }

  if (token.progress >= 0 && token.progress < FINISH_STEP) {
    if (token.progress === minActiveProgress) {
      score += 34;
    }
    if (activeOnBoard.length >= 2 && token.progress > minActiveProgress + 10) {
      score -= 14;
    }
    score += nextProgress * 0.45;
  }

  return score;
}

function chooseBotToken(player, validTokens, roll) {
  let bestToken = validTokens[0];
  let bestScore = -Infinity;

  validTokens.forEach((t) => {
    const s = scoreBotMove(player, t, roll);
    if (s > bestScore) {
      bestScore = s;
      bestToken = t;
    }
  });

  return bestToken;
}

// Garante no máximo 5 tentativas com o dado na saída (quando todos os peões estão na base)
function rollDiceForPlayer(player) {
  const allInYard = tokens
    .filter((t) => t.playerId === player.id)
    .every((t) => t.progress === -1);

  if (!allInYard) {
    exitMissStreakByPlayer.set(player.id, 0);
    return Math.floor(Math.random() * 6) + 1;
  }

  const misses = exitMissStreakByPlayer.get(player.id) || 0;
  if (misses >= 4) {
    exitMissStreakByPlayer.set(player.id, 0);
    return 6;
  }

  const rolled = Math.floor(Math.random() * 6) + 1;
  if (rolled === 6) {
    exitMissStreakByPlayer.set(player.id, 0);
  } else {
    exitMissStreakByPlayer.set(player.id, misses + 1);
  }

  return rolled;
}

function buildBoardGrid() {
  gridLayerEl.innerHTML = "";
  basePctElements.clear();
  baseEmojiElements.clear();
  const cellMap = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);

      if ((r < 6 && c < 6) || (r < 6 && c > 8) || (r > 8 && c > 8) || (r > 8 && c < 6)) {
        cell.classList.add("base-area");
      }

      gridLayerEl.appendChild(cell);
      cellMap[r][c] = cell;
    }
  }

  ["red", "green", "yellow", "blue"].forEach((colorId) => {
    const zone = document.createElement("div");
    zone.className = `base-zone ${colorId}`;

    const pctBadge = document.createElement("span");
    pctBadge.className = "base-pct-badge";
    pctBadge.textContent = "0%";
    zone.appendChild(pctBadge);
    basePctElements.set(colorId, pctBadge);

    const emojiBadge = document.createElement("div");
    emojiBadge.className = "base-emoji-badge";
    emojiBadge.dataset.colorId = colorId;
    emojiBadge.addEventListener("click", (e) => {
      e.stopPropagation();
      clearColorReaction(colorId);
      if (colorId === getHumanPlayerColorId()) {
        emojiButtons.forEach((btn) => btn.classList.remove("is-active"));
      }
    });
    zone.appendChild(emojiBadge);
    baseEmojiElements.set(colorId, emojiBadge);

    gridLayerEl.appendChild(zone);
  });

  PLAYERS_CONFIG.forEach((p) => {
    p.homeLane.forEach(([r, c]) => cellMap[r][c].classList.add(`home-${p.id}`));
  });

  MAIN_TRACK.forEach(([r, c], idx) => {
    if (SAFE_INDICES.has(idx)) cellMap[r][c].classList.add("safe");
  });

  const center = document.createElement("div");
  center.className = "center-goal";
  center.innerHTML = `
    <div class="goal-tri green"></div>
    <div class="goal-tri yellow"></div>
    <div class="goal-tri blue"></div>
    <div class="goal-tri red"></div>
  `;
  gridLayerEl.appendChild(center);

  return cellMap;
}

buildBoardGrid();

function getCellSizePx() {
  return boardEl.clientWidth / BOARD_SIZE;
}

function getGroupKey(player, token, r, c) {
  if (token.progress === FINISH_STEP) {
    return `goal-${player.id}-${token.index}`;
  }
  return `${r},${c}`;
}

function calculatePlayerPercentage(playerId) {
  const playerTokens = tokens.filter((t) => t.playerId === playerId);
  const stepsPerToken = FINISH_STEP + 1;
  const maxTotalSteps = stepsPerToken * 4;

  const currentSteps = playerTokens.reduce((sum, t) => {
    if (t.progress === -1) return sum;
    return sum + (t.progress + 1);
  }, 0);

  return Math.min(100, Math.round((currentSteps / maxTotalSteps) * 100));
}

function updateBoardBasePercentages() {
  const activeIds = new Set(activePlayers.map((p) => p.id));

  basePctElements.forEach((badgeEl, colorId) => {
    if (!activeIds.has(colorId)) {
      badgeEl.style.display = "none";
      return;
    }
    badgeEl.style.display = "inline-block";
    badgeEl.textContent = `${calculatePlayerPercentage(colorId)}%`;
  });
}

function updateColorSlotBadge(currentPlayer) {
  const chosenColorId = playerColorSelect.value;
  const chosenConfig =
    PLAYERS_CONFIG.find((p) => p.id === chosenColorId) || PLAYERS_CONFIG[0];

  const isBotTurn = Boolean(currentPlayer && currentPlayer.isBot);
  const badgeColorConfig = isBotTurn ? currentPlayer : chosenConfig;

  colorSlotBadgeEl.classList.remove("is-red", "is-green", "is-yellow", "is-blue", "is-compact");
  colorSlotBadgeEl.classList.add(`is-${badgeColorConfig.id}`);

  let label = badgeColorConfig.defaultName;
  let compact = false;

  if (isBotTurn) {
    label = `${badgeColorConfig.defaultName} Robô`;
    compact = true;
  } else if (currentPlayer && currentPlayer.id === chosenConfig.id) {
    label = `${badgeColorConfig.defaultName} Marcelo`;
    compact = true;
  }

  if (compact) {
    colorSlotBadgeEl.classList.add("is-compact");
  }

  colorSlotTextEl.textContent = label;
}

function render() {
  if (!activePlayers.length) return;

  const currentPlayer = activePlayers[currentPlayerIdx];
  currentPlayerNameEl.textContent = currentPlayer.name;
  turnCardEl.style.borderLeftColor = currentPlayer.colorHex;
  syncDiceColorToPlayer(currentPlayer);
  updateColorSlotBadge(currentPlayer);
  updateBoardBasePercentages();

  const movableIds = new Set();
  if (phase === "MOVE" && !currentPlayer.isBot && diceValue !== null) {
    tokens
      .filter((t) => t.playerId === currentPlayer.id && canTokenMove(t, diceValue))
      .forEach((t) => movableIds.add(t.id));
  }

  const cellPx = getCellSizePx();
  const coordGroups = new Map();

  tokens.forEach((token) => {
    const player = activePlayers.find((p) => p.id === token.playerId);
    const [r, c] = getTokenCoords(player, token);
    const key = getGroupKey(player, token, r, c);
    if (!coordGroups.has(key)) coordGroups.set(key, []);
    coordGroups.get(key).push({ token, player, r, c });
  });

  const visibleBadgeTokenId = new Set();
  const badgeCountByTokenId = new Map();

  coordGroups.forEach((group) => {
    if (group.length < 2) return;

    const representative =
      group.find((item) => item.token.id === movingTokenId) ||
      group.find((item) => movableIds.has(item.token.id)) ||
      group.find((item) => item.token.playerId === currentPlayer.id) ||
      group[group.length - 1];

    visibleBadgeTokenId.add(representative.token.id);
    badgeCountByTokenId.set(representative.token.id, group.length);
  });

  tokens.forEach((token) => {
    const player = activePlayers.find((p) => p.id === token.playerId);
    const [r, c] = getTokenCoords(player, token);
    const key = getGroupKey(player, token, r, c);
    const group = coordGroups.get(key) || [];

    let el = tokenElements.get(token.id);
    if (!el) {
      el = document.createElement("div");
      el.className = `token ${player.id}`;
      el.dataset.tokenId = token.id;
      tokensLayerEl.appendChild(el);
      tokenElements.set(token.id, el);
    }

    const tx = c * cellPx;
    const ty = r * cellPx;
    el.dataset.tx = String(tx);
    el.dataset.ty = String(ty);

    const isMoving = token.id === movingTokenId;
    const isMovable = movableIds.has(token.id);
    const isFinished = token.progress === FINISH_STEP;

    const isStackedSecondary =
      !isFinished && group.length >= 2 && !visibleBadgeTokenId.has(token.id) && !isMoving;

    el.classList.toggle("stacked-hidden", isStackedSecondary);
    el.classList.toggle("moving", isMoving);
    el.classList.toggle("movable", isMovable && !isStackedSecondary);

    const count = badgeCountByTokenId.get(token.id);
    el.textContent = !isFinished && count && count >= 2 ? String(count) : "";

    const scale = isMoving ? 1.16 : isFinished ? 0.68 : 1;
    el.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
  });

  const canHumanRoll = phase === "ROLL" && !currentPlayer.isBot;
  rollBtn.disabled = !canHumanRoll;
  diceEl.classList.toggle("is-ready", canHumanRoll);
}

function scheduleBotTurnIfNeeded() {
  const p = activePlayers[currentPlayerIdx];
  if (!p || !p.isBot || phase !== "ROLL") return;

  actionTimeout = setTimeout(() => {
    throwDiceOnBoard();
  }, 520);
}

function nextTurn(bonusRoll = false) {
  diceValue = null;
  movingTokenId = null;
  returnDiceToDock();

  if (!bonusRoll) {
    currentPlayerIdx = (currentPlayerIdx + 1) % activePlayers.length;
  }
  phase = "ROLL";
  const p = activePlayers[currentPlayerIdx];
  syncDiceColorToPlayer(p);

  if (!p.isBot) {
    statusMsgEl.textContent = bonusRoll
      ? `${p.name} ganhou nova jogada! Jogue o dado no tabuleiro.`
      : `Vez de ${p.name}. Arraste o dado para o tabuleiro ou toque nele.`;
  }

  render();
  scheduleBotTurnIfNeeded();
}

function checkCapture(movedToken, movedPlayer) {
  if (movedToken.progress < 0 || movedToken.progress >= TRACK_LENGTH) return [];
  const targetGlobalIdx = getGlobalTrackIndex(movedPlayer, movedToken.progress);
  if (SAFE_INDICES.has(targetGlobalIdx)) return [];

  const capturedPlayers = [];
  const seenIds = new Set();

  tokens.forEach((other) => {
    if (other.playerId === movedToken.playerId) return;
    if (other.progress < 0 || other.progress >= TRACK_LENGTH) return;
    const otherPlayer = activePlayers.find((p) => p.id === other.playerId);
    if (getGlobalTrackIndex(otherPlayer, other.progress) === targetGlobalIdx) {
      other.progress = -1;
      if (otherPlayer && !seenIds.has(otherPlayer.id)) {
        seenIds.add(otherPlayer.id);
        capturedPlayers.push(otherPlayer);
      }
    }
  });

  return capturedPlayers;
}

function checkWinner(player) {
  return tokens
    .filter((t) => t.playerId === player.id)
    .every((t) => t.progress === FINISH_STEP);
}

function finishTokenMove(token, player, rolledSix) {
  const capturedPlayers = checkCapture(token, player);
  const captured = capturedPlayers.length > 0;
  movingTokenId = null;

  if (captured) {
    if (player.isBot) {
      triggerBotCaptureReactions(player);
    } else {
      triggerHumanCaptureReactions(player, capturedPlayers);
    }
  }

  if (checkWinner(player)) {
    phase = "GAMEOVER";
    returnDiceToDock();
    statusMsgEl.textContent = `🏆 ${player.name} venceu o Marcelo Ludo!`;
    render();
    return;
  }

  if (captured && !player.isBot) {
    statusMsgEl.textContent = `${player.name} capturou um peão e ganha jogada extra!`;
  }

  if (captured || rolledSix || token.progress === FINISH_STEP) {
    nextTurn(true);
  } else {
    nextTurn(false);
  }
}

function moveToken(token) {
  if ((phase !== "MOVE" && phase !== "BOT_THINKING") || diceValue === null) return;
  const player = activePlayers[currentPlayerIdx];
  if (token.playerId !== player.id || !canTokenMove(token, diceValue)) return;

  phase = "ANIMATING";
  returnDiceToDock();
  movingTokenId = token.id;
  const rolledSix = diceValue === 6;

  if (token.progress === -1 && rolledSix) {
    token.progress = 0;
    exitMissStreakByPlayer.set(player.id, 0);
    render();
    actionTimeout = setTimeout(() => {
      finishTokenMove(token, player, rolledSix);
    }, 150);
    return;
  }

  let stepsLeft = diceValue;
  function stepOnce() {
    if (stepsLeft <= 0) {
      finishTokenMove(token, player, rolledSix);
      return;
    }
    token.progress += 1;
    stepsLeft -= 1;
    render();
    actionTimeout = setTimeout(stepOnce, 105);
  }

  stepOnce();
}

function onDiceRollComplete(rolledResult) {
  diceValue = rolledResult;
  const player = activePlayers[currentPlayerIdx];
  const validTokens = tokens.filter(
    (t) => t.playerId === player.id && canTokenMove(t, diceValue)
  );

  actionTimeout = setTimeout(() => {
    if (validTokens.length === 0) {
      if (!player.isBot) {
        statusMsgEl.textContent = `${player.name} tirou ${diceValue} e não tem peão para mover.`;
      }
      actionTimeout = setTimeout(() => nextTurn(false), 500);
      return;
    }

    if (player.isBot) {
      phase = "BOT_THINKING";
      render();
      const chosen = chooseBotToken(player, validTokens, diceValue);
      actionTimeout = setTimeout(() => moveToken(chosen), 260);
      return;
    }

    if (validTokens.length === 1) {
      phase = "MOVE";
      render();
      actionTimeout = setTimeout(() => moveToken(validTokens[0]), 220);
    } else {
      phase = "MOVE";
      statusMsgEl.textContent = `${player.name} tirou ${diceValue}: toque no peão destacado.`;
      render();
    }
  }, 1000);
}

// Lança o dado 3D dentro do tabuleiro com quique e giro realista
function throwDiceOnBoard(customTargetPos = null, flickVelocity = null) {
  if (phase !== "ROLL") return;
  clearTimers();
  phase = "ANIMATING";
  rollBtn.disabled = true;
  diceEl.classList.remove("is-ready");
  boardEl.classList.remove("dice-drop-target");

  const activePlayer = activePlayers[currentPlayerIdx];
  syncDiceColorToPlayer(activePlayer);

  const boardRect = boardEl.getBoundingClientRect();
  const startRect = diceEl.getBoundingClientRect();
  const diceSize = diceEl.offsetWidth || 52;

  const startX = startRect.left - boardRect.left;
  const startY = startRect.top - boardRect.top;

  const margin = diceSize * 0.6;
  const minX = boardRect.width * 0.24;
  const maxX = boardRect.width * 0.76 - diceSize;
  const minY = boardRect.height * 0.24;
  const maxY = boardRect.height * 0.76 - diceSize;

  let targetX = minX + Math.random() * Math.max(10, maxX - minX);
  let targetY = minY + Math.random() * Math.max(10, maxY - minY);

  if (customTargetPos) {
    const vx = flickVelocity ? flickVelocity.vx * 90 : 0;
    const vy = flickVelocity ? flickVelocity.vy * 90 : 0;
    targetX = Math.min(Math.max(customTargetPos.x - diceSize / 2 + vx, margin), boardRect.width - diceSize - margin);
    targetY = Math.min(Math.max(customTargetPos.y - diceSize / 2 + vy, margin), boardRect.height - diceSize - margin);
  }

  boardDiceLayerEl.appendChild(diceEl);
  diceEl.style.position = "absolute";
  diceEl.style.left = `${startX}px`;
  diceEl.style.top = `${startY}px`;
  diceEl.style.transform = "translate3d(0, 0, 0) scale(1.12)";
  diceEl.classList.add("is-airborne");
  diceOnBoard = true;

  const finalResult = rollDiceForPlayer(activePlayer);
  const targetRot = FACE_ROTATIONS[finalResult];
  const spinTurnsX = (Math.floor(Math.random() * 2) + 2) * 360 * (Math.random() > 0.5 ? 1 : -1);
  const spinTurnsY = (Math.floor(Math.random() * 2) + 2) * 360 * (Math.random() > 0.5 ? 1 : -1);
  const spinTurnsZ = (Math.floor(Math.random() * 2) + 1) * 360 * (Math.random() > 0.5 ? 1 : -1);

  const startRotX = Math.random() * 180;
  const startRotY = Math.random() * 180;

  diceCubeEl.classList.add("no-transition");

  const duration = 640;
  const t0 = performance.now();

  function animateThrow(now) {
    const elapsed = now - t0;
    const progress = Math.min(elapsed / duration, 1);

    const easeOut = 1 - Math.pow(1 - progress, 3);
    const curX = (targetX - startX) * easeOut;
    const curY = (targetY - startY) * easeOut;

    let bounceScale = 1;
    if (progress < 0.72) {
      const arc = Math.sin((progress / 0.72) * Math.PI);
      bounceScale = 1 + arc * 0.42;
    } else {
      const bounceProgress = (progress - 0.72) / 0.28;
      const smallBounce = Math.sin(bounceProgress * Math.PI);
      bounceScale = 1 + smallBounce * 0.14;
    }

    diceEl.style.transform = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0) scale(${bounceScale.toFixed(3)})`;

    const rotEase = 1 - Math.pow(1 - progress, 2.6);
    const rx = startRotX + (targetRot.x + spinTurnsX - startRotX) * rotEase;
    const ry = startRotY + (targetRot.y + spinTurnsY - startRotY) * rotEase;
    const rz = spinTurnsZ * (1 - rotEase);

    diceCubeEl.style.transform = `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg) rotateZ(${rz.toFixed(1)}deg)`;

    if (progress < 1) {
      diceAnimFrame = requestAnimationFrame(animateThrow);
    } else {
      diceAnimFrame = null;
      diceEl.classList.remove("is-airborne");
      diceEl.style.transform = `translate3d(${(targetX - startX).toFixed(1)}px, ${(targetY - startY).toFixed(1)}px, 0) scale(1)`;
      setDiceFaceImmediate(finalResult);
      onDiceRollComplete(finalResult);
    }
  }

  diceAnimFrame = requestAnimationFrame(animateThrow);
}

// Eventos de arrastar com o dedo / mouse para jogar o dado no tabuleiro
function handleDicePointerDown(e) {
  if (phase !== "ROLL") return;
  const currentPlayer = activePlayers[currentPlayerIdx];
  if (!currentPlayer || currentPlayer.isBot) return;

  isDraggingDice = true;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  dragCurrentX = e.clientX;
  dragCurrentY = e.clientY;
  dragStartTime = performance.now();

  diceEl.setPointerCapture(e.pointerId);
  diceEl.style.transition = "none";
  boardEl.classList.add("dice-drop-target");
}

function handleDicePointerMove(e) {
  if (!isDraggingDice) return;
  dragCurrentX = e.clientX;
  dragCurrentY = e.clientY;

  const dx = dragCurrentX - dragStartX;
  const dy = dragCurrentY - dragStartY;

  diceEl.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.18)`;
  diceCubeEl.classList.add("no-transition");
  diceCubeEl.style.transform = `rotateX(${(-dy * 1.4).toFixed(1)}deg) rotateY(${(dx * 1.4).toFixed(1)}deg)`;
}

function handleDicePointerUp(e) {
  if (!isDraggingDice) return;
  isDraggingDice = false;

  try {
    diceEl.releasePointerCapture(e.pointerId);
  } catch (_) {}

  boardEl.classList.remove("dice-drop-target");
  diceEl.style.transition = "";

  const dx = dragCurrentX - dragStartX;
  const dy = dragCurrentY - dragStartY;
  const dist = Math.hypot(dx, dy);
  const dt = Math.max(performance.now() - dragStartTime, 16);
  const vx = dx / dt;
  const vy = dy / dt;

  const boardRect = boardEl.getBoundingClientRect();
  const droppedInsideBoard =
    dragCurrentX >= boardRect.left - 24 &&
    dragCurrentX <= boardRect.right + 24 &&
    dragCurrentY >= boardRect.top - 24 &&
    dragCurrentY <= boardRect.bottom + 24;

  if (dist < 12) {
    diceEl.style.transform = "";
    throwDiceOnBoard();
    return;
  }

  if (droppedInsideBoard || dist >= 22) {
    const targetPos = droppedInsideBoard
      ? { x: dragCurrentX - boardRect.left, y: dragCurrentY - boardRect.top }
      : null;
    throwDiceOnBoard(targetPos, { vx, vy });
  } else {
    diceEl.style.transform = "";
    setDiceFaceImmediate(diceValue || 6);
  }
}

function handleBoardSelect(target) {
  if (phase !== "MOVE" || diceValue === null) return;
  const player = activePlayers[currentPlayerIdx];
  if (!player || player.isBot) return;

  const movableTokens = tokens.filter(
    (t) => t.playerId === player.id && canTokenMove(t, diceValue)
  );
  if (!movableTokens.length) return;

  const tokenEl = target.closest(".token");
  if (tokenEl) {
    const clicked = movableTokens.find((t) => t.id === tokenEl.dataset.tokenId);
    if (clicked) {
      moveToken(clicked);
      return;
    }
  }

  const cellEl = target.closest(".cell");
  if (cellEl) {
    const r = Number(cellEl.dataset.r);
    const c = Number(cellEl.dataset.c);
    const onCell = movableTokens.find((t) => {
      const [tr, tc] = getTokenCoords(player, t);
      return Math.round(tr) === r && Math.round(tc) === c;
    });
    if (onCell) moveToken(onCell);
  }
}

function buildPlayersForSession() {
  const chosenColorId = playerColorSelect.value;
  const chosenConfig =
    PLAYERS_CONFIG.find((p) => p.id === chosenColorId) || PLAYERS_CONFIG[0];
  const mode = gameModeSelect.value;
  const startIdx = PLAYERS_CONFIG.findIndex((p) => p.id === chosenConfig.id);

  if (mode.startsWith("bot")) {
    const botCount = Number(mode.replace("bot", "")) || 1;
    const totalPlayers = botCount + 1;
    const ordered = [];

    if (totalPlayers === 2) {
      ordered.push(PLAYERS_CONFIG[startIdx]);
      ordered.push(PLAYERS_CONFIG[(startIdx + 2) % PLAYERS_CONFIG.length]);
    } else {
      for (let i = 0; i < totalPlayers; i++) {
        ordered.push(PLAYERS_CONFIG[(startIdx + i) % PLAYERS_CONFIG.length]);
      }
    }

    return ordered.map((p, i) => ({
      ...p,
      name: i === 0 ? "Marcelo" : botCount === 1 ? "Robô" : `Robô ${i}`,
      isBot: i > 0
    }));
  }

  const count = Number(mode);
  const ordered = [];

  if (count === 2) {
    ordered.push(PLAYERS_CONFIG[startIdx]);
    ordered.push(PLAYERS_CONFIG[(startIdx + 2) % PLAYERS_CONFIG.length]);
  } else {
    for (let i = 0; i < count; i++) {
      ordered.push(PLAYERS_CONFIG[(startIdx + i) % PLAYERS_CONFIG.length]);
    }
  }

  return ordered.map((p, i) => ({
    ...p,
    name: i === 0 ? "Marcelo" : p.defaultName,
    isBot: false
  }));
}

function initGame() {
  clearTimers();
  clearAllReactions();
  returnDiceToDock();
  tokensLayerEl.innerHTML = "";
  tokenElements.clear();
  exitMissStreakByPlayer.clear();

  activePlayers = buildPlayersForSession();

  tokens = [];
  activePlayers.forEach((player) => {
    exitMissStreakByPlayer.set(player.id, 0);
    for (let i = 0; i < 4; i++) {
      tokens.push({
        id: `${player.id}-${i}`,
        playerId: player.id,
        index: i,
        progress: -1
      });
    }
  });

  currentPlayerIdx = 0;
  diceValue = null;
  movingTokenId = null;
  setDiceFaceImmediate(6);
  phase = "ROLL";
  syncDiceColorToPlayer(activePlayers[0]);
  statusMsgEl.textContent = `Vez de ${activePlayers[0].name}. Arraste o dado para o tabuleiro!`;
  render();
  scheduleBotTurnIfNeeded();
}

window.addEventListener("resize", () => {
  if (diceOnBoard && phase !== "MOVE") {
    returnDiceToDock();
  }
  render();
});

boardEl.addEventListener("pointerdown", (e) => {
  if (e.button !== undefined && e.button !== 0) return;
  handleBoardSelect(e.target);
});

boardEl.addEventListener("click", (e) => {
  handleBoardSelect(e.target);
});

diceEl.addEventListener("pointerdown", handleDicePointerDown);
window.addEventListener("pointermove", handleDicePointerMove);
window.addEventListener("pointerup", handleDicePointerUp);
window.addEventListener("pointercancel", handleDicePointerUp);

emojiButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    handleHumanEmojiClick(btn.dataset.emoji, btn);
  });
});

rollBtn.addEventListener("click", () => throwDiceOnBoard());
diceEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    throwDiceOnBoard();
  }
});
restartBtn.addEventListener("click", initGame);
gameModeSelect.addEventListener("change", initGame);
playerColorSelect.addEventListener("change", initGame);

// Controle do leitor de música (audio/starwars-theme.mp3)
const bgMusicEl = document.getElementById("bgMusic");
const playPauseBtnEl = document.getElementById("playPauseBtn");
const musicMuteBtnEl = document.getElementById("musicMuteBtn");

function syncMusicUI() {
  if (!bgMusicEl) return;

  if (playPauseBtnEl) {
    const isPaused = bgMusicEl.paused;
    const iconEl = playPauseBtnEl.querySelector(".music-play-icon");
    const textEl = playPauseBtnEl.querySelector(".music-play-text");
    if (iconEl) iconEl.textContent = isPaused ? "▶" : "❚❚";
    if (textEl) textEl.textContent = isPaused ? "MUSIC" : "Pausar";
    playPauseBtnEl.classList.toggle("is-paused", isPaused);
  }

  if (musicMuteBtnEl) {
    const isMuted = bgMusicEl.muted;
    musicMuteBtnEl.textContent = isMuted ? "🔇 Som" : "🔊 Som";
    musicMuteBtnEl.classList.toggle("is-muted", isMuted);
  }
}

if (bgMusicEl) {
  bgMusicEl.addEventListener("play", syncMusicUI);
  bgMusicEl.addEventListener("pause", syncMusicUI);
  bgMusicEl.addEventListener("volumechange", syncMusicUI);
}

if (playPauseBtnEl && bgMusicEl) {
  playPauseBtnEl.addEventListener("click", () => {
    if (bgMusicEl.paused) {
      bgMusicEl.play().catch(() => {});
    } else {
      bgMusicEl.pause();
    }
    syncMusicUI();
  });
}

if (musicMuteBtnEl && bgMusicEl) {
  musicMuteBtnEl.addEventListener("click", () => {
    bgMusicEl.muted = !bgMusicEl.muted;
    syncMusicUI();
  });
}

syncMusicUI();
initGame();