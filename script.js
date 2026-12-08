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

// Centro do tabuleiro vai de linha 6.0 a 9.0 e coluna 6.0 a 9.0 (considerando margem do token de 0.11).
// Coordenadas [linha, coluna] dentro de cada triângulo no centro:
// - Vermelho = triângulo esquerdo (coluna baixa ~6.22..6.52, linha central ~7.11)
// - Verde    = triângulo superior (linha baixa ~6.22..6.52, coluna central ~7.11)
// - Amarelo  = triângulo direito (coluna alta ~7.62..7.92, linha central ~7.11)
// - Azul     = triângulo inferior (linha alta ~7.62..7.92, coluna central ~7.11)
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

const DICE_FACES = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

const boardEl = document.getElementById("board");
const gridLayerEl = document.getElementById("gridLayer");
const tokensLayerEl = document.getElementById("tokensLayer");
const diceEl = document.getElementById("dice");
const rollBtn = document.getElementById("rollBtn");
const restartBtn = document.getElementById("restartBtn");
const gameModeSelect = document.getElementById("gameMode");
const playerColorSelect = document.getElementById("playerColor");
const colorSlotBadgeEl = document.getElementById("colorSlotBadge");
const colorSlotTextEl = document.getElementById("colorSlotText");
const currentPlayerNameEl = document.getElementById("currentPlayerName");
const turnCardEl = document.getElementById("turnCard");
const statusMsgEl = document.getElementById("statusMsg");

let activePlayers = [];
let tokens = [];
let tokenElements = new Map();
let currentPlayerIdx = 0;
let diceValue = null;
let phase = "ROLL";
let diceInterval = null;
let actionTimeout = null;
let movingTokenId = null;

function clearTimers() {
  if (diceInterval) {
    clearInterval(diceInterval);
    diceInterval = null;
  }
  if (actionTimeout) {
    clearTimeout(actionTimeout);
    actionTimeout = null;
  }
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
  const nextProgress = token.progress === -1 && roll === 6 ? 0 : token.progress + roll;
  let score = 0;

  if (nextProgress === FINISH_STEP) score += 120;
  if (willCaptureAt(player, nextProgress)) score += 100;
  if (token.progress === -1 && roll === 6) score += 80;

  if (nextProgress >= 0 && nextProgress < TRACK_LENGTH) {
    const gIdx = getGlobalTrackIndex(player, nextProgress);
    if (SAFE_INDICES.has(gIdx)) score += 35;
  }

  if (nextProgress >= TRACK_LENGTH) score += 45;
  score += nextProgress;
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

function buildBoardGrid() {
  gridLayerEl.innerHTML = "";
  const cellMap = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);

      if (r < 6 && c < 6) cell.classList.add("base-red");
      else if (r < 6 && c > 8) cell.classList.add("base-green");
      else if (r > 8 && c > 8) cell.classList.add("base-yellow");
      else if (r > 8 && c < 6) cell.classList.add("base-blue");

      gridLayerEl.appendChild(cell);
      cellMap[r][c] = cell;
    }
  }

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
  updateColorSlotBadge(currentPlayer);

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
}

function scheduleBotTurnIfNeeded() {
  const p = activePlayers[currentPlayerIdx];
  if (!p || !p.isBot || phase !== "ROLL") return;

  actionTimeout = setTimeout(() => {
    rollDice();
  }, 460);
}

function nextTurn(bonusRoll = false) {
  diceValue = null;
  movingTokenId = null;
  if (!bonusRoll) {
    currentPlayerIdx = (currentPlayerIdx + 1) % activePlayers.length;
  }
  phase = "ROLL";
  const p = activePlayers[currentPlayerIdx];

  if (!p.isBot) {
    statusMsgEl.textContent = bonusRoll
      ? `${p.name} ganhou nova jogada! Toque em Rolar Dado.`
      : `Vez de ${p.name}. Toque em Rolar Dado.`;
  }

  render();
  scheduleBotTurnIfNeeded();
}

function checkCapture(movedToken, movedPlayer) {
  if (movedToken.progress < 0 || movedToken.progress >= TRACK_LENGTH) return false;
  const targetGlobalIdx = getGlobalTrackIndex(movedPlayer, movedToken.progress);
  if (SAFE_INDICES.has(targetGlobalIdx)) return false;

  let capturedAny = false;
  tokens.forEach((other) => {
    if (other.playerId === movedToken.playerId) return;
    if (other.progress < 0 || other.progress >= TRACK_LENGTH) return;
    const otherPlayer = activePlayers.find((p) => p.id === other.playerId);
    if (getGlobalTrackIndex(otherPlayer, other.progress) === targetGlobalIdx) {
      other.progress = -1;
      capturedAny = true;
    }
  });
  return capturedAny;
}

function checkWinner(player) {
  return tokens
    .filter((t) => t.playerId === player.id)
    .every((t) => t.progress === FINISH_STEP);
}

function finishTokenMove(token, player, rolledSix) {
  const captured = checkCapture(token, player);
  movingTokenId = null;

  if (checkWinner(player)) {
    phase = "GAMEOVER";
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
  movingTokenId = token.id;
  const rolledSix = diceValue === 6;

  if (token.progress === -1 && rolledSix) {
    token.progress = 0;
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

function rollDice() {
  if (phase !== "ROLL") return;
  clearTimers();
  phase = "ANIMATING";
  rollBtn.disabled = true;
  diceEl.classList.add("rolling");

  let ticks = 0;
  diceInterval = setInterval(() => {
    const temp = Math.floor(Math.random() * 6) + 1;
    diceEl.textContent = DICE_FACES[temp];
    ticks++;

    if (ticks >= 7) {
      clearInterval(diceInterval);
      diceInterval = null;
      diceEl.classList.remove("rolling");

      diceValue = Math.floor(Math.random() * 6) + 1;
      diceEl.textContent = DICE_FACES[diceValue];

      const player = activePlayers[currentPlayerIdx];
      const validTokens = tokens.filter(
        (t) => t.playerId === player.id && canTokenMove(t, diceValue)
      );

      if (validTokens.length === 0) {
        if (!player.isBot) {
          statusMsgEl.textContent = `${player.name} tirou ${diceValue} e não tem peão para mover.`;
        }
        actionTimeout = setTimeout(() => nextTurn(false), 580);
        return;
      }

      if (player.isBot) {
        phase = "BOT_THINKING";
        render();
        const chosen = chooseBotToken(player, validTokens, diceValue);
        actionTimeout = setTimeout(() => moveToken(chosen), 300);
        return;
      }

      if (validTokens.length === 1) {
        phase = "MOVE";
        render();
        actionTimeout = setTimeout(() => moveToken(validTokens[0]), 140);
      } else {
        phase = "MOVE";
        statusMsgEl.textContent = `${player.name} tirou ${diceValue}: toque no peão destacado.`;
        render();
      }
    }
  }, 38);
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

  if (mode === "bot") {
    const startIdx = PLAYERS_CONFIG.findIndex((p) => p.id === chosenConfig.id);
    const opponentConfig = PLAYERS_CONFIG[(startIdx + 2) % PLAYERS_CONFIG.length];
    return [
      {
        ...chosenConfig,
        name: "Marcelo",
        isBot: false
      },
      {
        ...opponentConfig,
        name: "Robô",
        isBot: true
      }
    ];
  }

  const count = Number(mode);
  const startIdx = PLAYERS_CONFIG.findIndex((p) => p.id === chosenConfig.id);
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
  tokensLayerEl.innerHTML = "";
  tokenElements.clear();

  activePlayers = buildPlayersForSession();

  tokens = [];
  activePlayers.forEach((player) => {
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
  diceEl.textContent = "🎲";
  phase = "ROLL";
  statusMsgEl.textContent = `Vez de ${activePlayers[0].name}. Toque em Rolar Dado!`;
  render();
  scheduleBotTurnIfNeeded();
}

window.addEventListener("resize", () => {
  render();
});

boardEl.addEventListener("pointerdown", (e) => {
  if (e.button !== undefined && e.button !== 0) return;
  handleBoardSelect(e.target);
});

boardEl.addEventListener("click", (e) => {
  handleBoardSelect(e.target);
});

rollBtn.addEventListener("click", rollDice);
diceEl.addEventListener("click", rollDice);
diceEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    rollDice();
  }
});
restartBtn.addEventListener("click", initGame);
gameModeSelect.addEventListener("change", initGame);
playerColorSelect.addEventListener("change", initGame);

initGame();