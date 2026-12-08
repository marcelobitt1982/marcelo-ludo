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

const PLAYERS_CONFIG = [
  {
    id: "red",
    name: "Vermelho",
    colorHex: "#ff2e63",
    startIndex: 0,
    yardCells: [[2, 2], [2, 3], [3, 2], [3, 3]],
    homeLane: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]]
  },
  {
    id: "green",
    name: "Verde",
    colorHex: "#00e676",
    startIndex: 13,
    yardCells: [[2, 11], [2, 12], [3, 11], [3, 12]],
    homeLane: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]]
  },
  {
    id: "yellow",
    name: "Amarelo",
    colorHex: "#ffd600",
    startIndex: 26,
    yardCells: [[11, 11], [11, 12], [12, 11], [12, 12]],
    homeLane: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]]
  },
  {
    id: "blue",
    name: "Azul",
    colorHex: "#00b0ff",
    startIndex: 39,
    yardCells: [[11, 2], [11, 3], [12, 2], [12, 3]],
    homeLane: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]
  }
];

const DICE_FACES = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

const boardEl = document.getElementById("board");
const diceEl = document.getElementById("dice");
const rollBtn = document.getElementById("rollBtn");
const restartBtn = document.getElementById("restartBtn");
const playerCountSelect = document.getElementById("playerCount");
const currentPlayerNameEl = document.getElementById("currentPlayerName");
const turnCardEl = document.getElementById("turnCard");
const statusMsgEl = document.getElementById("statusMsg");

let activePlayers = [];
let tokens = [];
let currentPlayerIdx = 0;
let diceValue = null;
let phase = "ROLL";
let diceInterval = null;
let stepTimeout = null;

function clearTimers() {
  if (diceInterval) {
    clearInterval(diceInterval);
    diceInterval = null;
  }
  if (stepTimeout) {
    clearTimeout(stepTimeout);
    stepTimeout = null;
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
  return [7, 7];
}

function canTokenMove(token, roll) {
  if (token.progress === FINISH_STEP) return false;
  if (token.progress === -1) return roll === 6;
  return token.progress + roll <= FINISH_STEP;
}

function buildBoardGrid() {
  boardEl.innerHTML = "";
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

      boardEl.appendChild(cell);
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
  center.textContent = "FIM";
  boardEl.appendChild(center);

  return cellMap;
}

const cellGrid = buildBoardGrid();

function render() {
  cellGrid.flat().forEach((cell) => {
    cell.querySelectorAll(".token").forEach((el) => el.remove());
  });

  if (!activePlayers.length) return;

  const currentPlayer = activePlayers[currentPlayerIdx];
  currentPlayerNameEl.textContent = currentPlayer.name;
  turnCardEl.style.borderLeftColor = currentPlayer.colorHex;

  const movableIds = new Set();
  if (phase === "MOVE" && diceValue !== null) {
    tokens
      .filter((t) => t.playerId === currentPlayer.id && canTokenMove(t, diceValue))
      .forEach((t) => movableIds.add(t.id));
  }

  tokens.forEach((token) => {
    const player = activePlayers.find((p) => p.id === token.playerId);
    const [r, c] = getTokenCoords(player, token);
    const cell = cellGrid[r][c];

    const el = document.createElement("div");
    el.className = `token ${player.id}`;
    el.dataset.tokenId = token.id;
    if (movableIds.has(token.id)) {
      el.classList.add("movable");
    }
    cell.appendChild(el);
  });

  rollBtn.disabled = phase !== "ROLL";
}

function nextTurn(bonusRoll = false) {
  diceValue = null;
  if (!bonusRoll) {
    currentPlayerIdx = (currentPlayerIdx + 1) % activePlayers.length;
  }
  phase = "ROLL";
  const p = activePlayers[currentPlayerIdx];
  statusMsgEl.textContent = bonusRoll
    ? `${p.name} ganhou nova jogada! Toque em Rolar Dado.`
    : `Vez de ${p.name}. Toque em Rolar Dado.`;
  render();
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

  if (checkWinner(player)) {
    phase = "GAMEOVER";
    statusMsgEl.textContent = `🏆 ${player.name} venceu o Marcelo Ludo!`;
    render();
    return;
  }

  if (captured) {
    statusMsgEl.textContent = `${player.name} capturou um peão e ganha jogada extra!`;
    nextTurn(true);
  } else if (rolledSix || token.progress === FINISH_STEP) {
    nextTurn(true);
  } else {
    nextTurn(false);
  }
}

function moveToken(token) {
  if (phase !== "MOVE" || diceValue === null) return;
  const player = activePlayers[currentPlayerIdx];
  if (token.playerId !== player.id || !canTokenMove(token, diceValue)) return;

  phase = "ANIMATING";
  const rolledSix = diceValue === 6;

  if (token.progress === -1 && rolledSix) {
    token.progress = 0;
    render();
    finishTokenMove(token, player, rolledSix);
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
    stepTimeout = setTimeout(stepOnce, 120);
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

    if (ticks >= 8) {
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
        statusMsgEl.textContent = `${player.name} tirou ${diceValue} e não tem peão para mover.`;
        stepTimeout = setTimeout(() => nextTurn(false), 750);
      } else if (validTokens.length === 1) {
        phase = "MOVE";
        render();
        stepTimeout = setTimeout(() => moveToken(validTokens[0]), 180);
      } else {
        phase = "MOVE";
        statusMsgEl.textContent = `${player.name} tirou ${diceValue}: toque no peão destacado.`;
        render();
      }
    }
  }, 45);
}

function initGame() {
  clearTimers();
  const count = Number(playerCountSelect.value);
  activePlayers =
    count === 2
      ? [PLAYERS_CONFIG[0], PLAYERS_CONFIG[2]]
      : PLAYERS_CONFIG.slice(0, count);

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
  diceEl.textContent = "🎲";
  phase = "ROLL";
  statusMsgEl.textContent = `Vez de ${activePlayers[0].name}. Toque em Rolar Dado!`;
  render();
}

boardEl.addEventListener("click", (e) => {
  if (phase !== "MOVE" || diceValue === null) return;
  const player = activePlayers[currentPlayerIdx];
  const movableTokens = tokens.filter(
    (t) => t.playerId === player.id && canTokenMove(t, diceValue)
  );
  if (!movableTokens.length) return;

  const tokenEl = e.target.closest(".token");
  if (tokenEl) {
    const clicked = movableTokens.find((t) => t.id === tokenEl.dataset.tokenId);
    if (clicked) {
      moveToken(clicked);
      return;
    }
  }

  const cellEl = e.target.closest(".cell");
  if (cellEl) {
    const r = Number(cellEl.dataset.r);
    const c = Number(cellEl.dataset.c);
    const onCell = movableTokens.find((t) => {
      const [tr, tc] = getTokenCoords(player, t);
      return tr === r && tc === c;
    });
    if (onCell) moveToken(onCell);
  }
});

rollBtn.addEventListener("click", rollDice);
diceEl.addEventListener("click", rollDice);
restartBtn.addEventListener("click", initGame);
playerCountSelect.addEventListener("change", initGame);

initGame();