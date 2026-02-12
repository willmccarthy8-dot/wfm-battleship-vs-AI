import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

const BOARD_SIZE = 10
const SHIP_LENGTHS = [5, 4, 3, 3, 2]

const PIRATE_PHRASES = [
  '💥 Direct cannon hit!',
  '🔥 She’s taking on water!',
  '💣 Boom! That’s a broadside!',
  '🚢 Hull breach confirmed!',
  '☠️ Send her to the depths!',
  '🏴‍☠️ Argh! That’ll leave a mark!',
  '💥 Shiver me timbers — that be a hit!',
  '🔥 Set ’em ablaze, matey!',
  '💣 Powder and smoke — another strike!',
  '🚢 Right in the hull!',
  '☠️ Down she goes!',
  '🏴‍☠️ A fine shot, captain!',
  '💥 Cannonball connects!',
  '🔥 She’s burnin’ from stem to stern!',
  '💣 That’ll rattle their riggin’!',
]

function createEmptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => ({ shipId: null, shot: false })),
  )
}

function keyFor(r, c) {
  return `${r},${c}`
}

function getShipCells(startRow, startCol, length, orientation) {
  const cells = []
  for (let i = 0; i < length; i++) {
    const r = orientation === 'H' ? startRow : startRow + i
    const c = orientation === 'H' ? startCol + i : startCol
    cells.push([r, c])
  }
  return cells
}

function inBoundsCells(cells) {
  return cells.every(([r, c]) => r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE)
}

function canPlaceShip(board, cells) {
  if (!inBoundsCells(cells)) return false
  for (const [r, c] of cells) {
    if (board[r][c].shipId !== null) return false
  }
  return true
}

function cloneBoard(board) {
  return board.map((row) => row.map((cell) => ({ ...cell })))
}

function placeShipOnBoard(board, shipId, cells) {
  const next = cloneBoard(board)
  for (const [r, c] of cells) {
    next[r][c].shipId = shipId
  }
  return next
}

function computeSunkShipIds(board, ships) {
  const sunk = new Set()
  for (const ship of ships) {
    const allHit = ship.cells.every(([r, c]) => board[r][c].shot)
    if (allHit) sunk.add(ship.id)
  }
  return sunk
}

function allShipsSunk(board, ships) {
  if (ships.length === 0) return false
  return ships.every((s) => s.cells.every(([r, c]) => board[r][c].shot))
}

function randomInt(max) {
  return Math.floor(Math.random() * max)
}

function generateRandomFleet() {
  let board = createEmptyBoard()
  const ships = []
  for (let i = 0; i < SHIP_LENGTHS.length; i++) {
    const length = SHIP_LENGTHS[i]
    let placed = false
    let guard = 0
    while (!placed) {
      guard++
      if (guard > 5000) throw new Error('Failed to place AI fleet')

      const orientation = Math.random() < 0.5 ? 'H' : 'V'
      const startRow = randomInt(BOARD_SIZE)
      const startCol = randomInt(BOARD_SIZE)
      const cells = getShipCells(startRow, startCol, length, orientation)

      if (!canPlaceShip(board, cells)) continue
      const id = `S${i}`
      board = placeShipOnBoard(board, id, cells)
      ships.push({ id, length, cells })
      placed = true
    }
  }
  return { board, ships }
}

function App() {
  const [theme, setTheme] = useState(() => {
    if (typeof window === 'undefined') return 'light'
    const saved = window.localStorage.getItem('battleship-theme')
    if (saved === 'light' || saved === 'dark') return saved
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)')?.matches
    return prefersDark ? 'dark' : 'light'
  })

  useEffect(() => {
    if (typeof document === 'undefined') return
    document.documentElement.setAttribute('data-theme', theme)
    window.localStorage.setItem('battleship-theme', theme)
  }, [theme])

  const [playerBoard, setPlayerBoard] = useState(() => createEmptyBoard())
  const [aiBoard, setAiBoard] = useState(() => createEmptyBoard())

  const [playerShips, setPlayerShips] = useState([])
  const [aiShips, setAiShips] = useState([])

  const playerShipsRef = useRef(playerShips)
  const aiShipsRef = useRef(aiShips)

  const [placementIndex, setPlacementIndex] = useState(0)
  const [orientation, setOrientation] = useState('H')
  const [hoverCell, setHoverCell] = useState(null)

  const [phase, setPhase] = useState('placement')
  const [status, setStatus] = useState('Place your ships to begin.')
  const [winner, setWinner] = useState(null)
  const [turn, setTurn] = useState('player')
  const [aiThinking, setAiThinking] = useState(false)

  const [hitEffectCell, setHitEffectCell] = useState(null)
  const [pirateToast, setPirateToast] = useState(null)
  const [pirateToastFading, setPirateToastFading] = useState(false)

  const winnerRef = useRef(winner)
  const turnRef = useRef(turn)

  const aiPendingShotRef = useRef(null)
  const hitEffectTimeoutRef = useRef(null)
  const toastTimeoutRef = useRef(null)

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false
    return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
  }, [])

  useEffect(() => {
    playerShipsRef.current = playerShips
  }, [playerShips])

  useEffect(() => {
    aiShipsRef.current = aiShips
  }, [aiShips])

  useEffect(() => {
    winnerRef.current = winner
  }, [winner])

  useEffect(() => {
    turnRef.current = turn
  }, [turn])

  const remainingToPlace = SHIP_LENGTHS.length - placementIndex
  const nextShipLength = SHIP_LENGTHS[placementIndex] ?? null

  const playerSunkIds = useMemo(
    () => computeSunkShipIds(playerBoard, playerShips),
    [playerBoard, playerShips],
  )
  const aiSunkIds = useMemo(() => computeSunkShipIds(aiBoard, aiShips), [aiBoard, aiShips])

  const previewCells = useMemo(() => {
    if (phase !== 'placement') return []
    if (!hoverCell) return []
    if (!nextShipLength) return []
    const [r, c] = hoverCell
    return getShipCells(r, c, nextShipLength, orientation)
  }, [phase, hoverCell, nextShipLength, orientation])

  const previewValid = useMemo(() => {
    if (phase !== 'placement') return false
    if (previewCells.length === 0) return false
    return canPlaceShip(playerBoard, previewCells)
  }, [phase, playerBoard, previewCells])

  function restart() {
    if (aiPendingShotRef.current) {
      window.clearTimeout(aiPendingShotRef.current)
      aiPendingShotRef.current = null
    }

    if (hitEffectTimeoutRef.current) {
      window.clearTimeout(hitEffectTimeoutRef.current)
      hitEffectTimeoutRef.current = null
    }

    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current)
      toastTimeoutRef.current = null
    }

    setPlayerBoard(createEmptyBoard())
    setAiBoard(createEmptyBoard())
    setPlayerShips([])
    setAiShips([])
    setPlacementIndex(0)
    setOrientation('H')
    setHoverCell(null)
    setPhase('placement')
    setStatus('Place your ships to begin.')
    setWinner(null)
    setTurn('player')
    setAiThinking(false)

    setHitEffectCell(null)
    setPirateToast(null)
    setPirateToastFading(false)
  }

  useEffect(() => {
    return () => {
      if (aiPendingShotRef.current) window.clearTimeout(aiPendingShotRef.current)
      if (hitEffectTimeoutRef.current) window.clearTimeout(hitEffectTimeoutRef.current)
      if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current)
    }
  }, [])

  function onPlaceClick(row, col) {
    if (phase !== 'placement') return
    if (!nextShipLength) return

    const cells = getShipCells(row, col, nextShipLength, orientation)
    if (!canPlaceShip(playerBoard, cells)) {
      setStatus('Invalid placement: keep ships in bounds and non-overlapping.')
      return
    }

    const shipId = `P${placementIndex}`
    setPlayerBoard((b) => placeShipOnBoard(b, shipId, cells))
    setPlayerShips((s) => [...s, { id: shipId, length: nextShipLength, cells }])
    setPlacementIndex((i) => i + 1)
  }

  useEffect(() => {
    if (phase !== 'placement') return
    if (placementIndex < SHIP_LENGTHS.length) {
      const len = SHIP_LENGTHS[placementIndex]
      setStatus(`Place a ship of length ${len}. (${remainingToPlace} remaining)`) 
      return
    }

    const { board, ships } = generateRandomFleet()
    setAiBoard(board)
    setAiShips(ships)
    setPhase('battle')
    setTurn('player')
    setStatus('Battle started: click the AI board to fire!')
  }, [phase, placementIndex, remainingToPlace])

  function fireAtBoard(board, row, col) {
    const next = cloneBoard(board)
    const cell = next[row][col]
    if (cell.shot) return { nextBoard: board, result: null }
    cell.shot = true
    const hit = cell.shipId !== null
    return { nextBoard: next, result: hit ? 'hit' : 'miss' }
  }

  function scheduleAiShotOnce() {
    if (aiPendingShotRef.current) return
    if (winnerRef.current) return
    if (phase !== 'battle') return
    if (turnRef.current !== 'ai') return

    setAiThinking(true)
    aiPendingShotRef.current = window.setTimeout(() => {
      aiPendingShotRef.current = null
      setAiThinking(false)
      aiTakeShot()
    }, 450)
  }

  function onPlayerFire(row, col) {
    if (phase !== 'battle') return
    if (winner) return
    if (turn !== 'player') return
    if (aiBoard[row][col].shot) return

    const { nextBoard, result } = fireAtBoard(aiBoard, row, col)
    setAiBoard(nextBoard)

    if (result === 'hit') setStatus('Hit!')
    if (result === 'miss') setStatus('Miss.')

    if (result === 'hit') {
      const phrase = PIRATE_PHRASES[randomInt(PIRATE_PHRASES.length)]
      setPirateToastFading(false)
      setPirateToast(phrase)
      if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current)
      toastTimeoutRef.current = window.setTimeout(() => {
        setPirateToastFading(true)
        toastTimeoutRef.current = window.setTimeout(() => {
          setPirateToast(null)
          setPirateToastFading(false)
          toastTimeoutRef.current = null
        }, 300)
      }, 2500)

      setHitEffectCell({ r: row, c: col, id: Date.now() })
      if (hitEffectTimeoutRef.current) window.clearTimeout(hitEffectTimeoutRef.current)
      hitEffectTimeoutRef.current = window.setTimeout(() => {
        setHitEffectCell(null)
        hitEffectTimeoutRef.current = null
      }, 700)
    }

    const playerWon = allShipsSunk(nextBoard, aiShipsRef.current)
    if (playerWon) {
      setWinner('player')
      setStatus('You win! All enemy ships have been sunk.')
      if (aiPendingShotRef.current) {
        window.clearTimeout(aiPendingShotRef.current)
        aiPendingShotRef.current = null
      }

      if (hitEffectTimeoutRef.current) {
        window.clearTimeout(hitEffectTimeoutRef.current)
        hitEffectTimeoutRef.current = null
      }

      if (toastTimeoutRef.current) {
        window.clearTimeout(toastTimeoutRef.current)
        toastTimeoutRef.current = null
      }

      setAiThinking(false)

      return
    }

    setTurn('ai')
    turnRef.current = 'ai'
    scheduleAiShotOnce()
  }

  function aiTakeShot() {
    if (winnerRef.current) return
    if (phase !== 'battle') return
    if (turnRef.current !== 'ai') return

    setPlayerBoard((current) => {
      const candidates = []
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          if (!current[r][c].shot) candidates.push([r, c])
        }
      }
      if (candidates.length === 0) return current

      const [r, c] = candidates[randomInt(candidates.length)]
      const { nextBoard, result } = fireAtBoard(current, r, c)

      if (result === 'hit') setStatus(`AI hit at ${String.fromCharCode(65 + c)}${r + 1}.`)
      if (result === 'miss') setStatus(`AI missed at ${String.fromCharCode(65 + c)}${r + 1}.`)

      const aiWon = allShipsSunk(nextBoard, playerShipsRef.current)
      if (aiWon) {
        setWinner('ai')
        setStatus('You lose. The AI sank your fleet.')

        if (aiPendingShotRef.current) {
          window.clearTimeout(aiPendingShotRef.current)
          aiPendingShotRef.current = null
        }

        setTurn('player')
        turnRef.current = 'player'
      }
      return nextBoard
    })

    if (!winnerRef.current) {
      setTurn('player')
      turnRef.current = 'player'
    }
  }

  function isInPreview(r, c) {
    return previewCells.some(([rr, cc]) => rr === r && cc === c)
  }

  function renderCell({ board, isEnemy, r, c }) {
    const cell = board[r][c]
    const hasShip = cell.shipId !== null
    const isShot = cell.shot
    const showShip = !isEnemy && hasShip

    const sunkSet = isEnemy ? aiSunkIds : playerSunkIds
    const isSunkShipCell = cell.shipId !== null && sunkSet.has(cell.shipId)

    const preview = phase === 'placement' && !isEnemy && isInPreview(r, c)

    let className = 'cell'
    if (showShip) className += ' cell-ship'
    if (preview) className += previewValid ? ' cell-preview-ok' : ' cell-preview-bad'
    if (isShot && hasShip) className += ' cell-hit'
    if (isShot && !hasShip) className += ' cell-miss'
    if (isSunkShipCell) className += ' cell-sunk'
    if (winner && isEnemy && hasShip) className += ' cell-reveal'

    const label = isShot ? (hasShip ? 'X' : '•') : ''
    const showHitEffect =
      isEnemy &&
      hitEffectCell &&
      hitEffectCell.r === r &&
      hitEffectCell.c === c &&
      phase === 'battle'
    return (
      <button
        key={keyFor(r, c)}
        type="button"
        className={className}
        disabled={
          (phase === 'battle' && (!isEnemy || winner)) ||
          (phase === 'placement' && isEnemy) ||
          (phase === 'battle' && isEnemy && (isShot || turn !== 'player' || aiThinking))
        }
        onMouseEnter={() => {
          if (phase !== 'placement' || isEnemy) return
          setHoverCell([r, c])
        }}
        onMouseLeave={() => {
          if (phase !== 'placement' || isEnemy) return
          setHoverCell(null)
        }}
        onFocus={() => {
          if (phase !== 'placement' || isEnemy) return
          setHoverCell([r, c])
        }}
        onBlur={() => {
          if (phase !== 'placement' || isEnemy) return
          setHoverCell(null)
        }}
        onPointerDown={(e) => {
          e.preventDefault()
          if (phase === 'placement' && !isEnemy) onPlaceClick(r, c)
          if (phase === 'battle' && isEnemy) onPlayerFire(r, c)
        }}
        aria-label={
          isEnemy
            ? `AI board ${String.fromCharCode(65 + c)}${r + 1}`
            : `Your board ${String.fromCharCode(65 + c)}${r + 1}`
        }
      >
        {showHitEffect && (
          <span
            className={
              prefersReducedMotion
                ? 'hitfx hitfx-reduced'
                : 'hitfx'
            }
            aria-hidden="true"
          >
            <span className="hitfx-emoji">💥</span>
            {!prefersReducedMotion && <span className="hitfx-ring" />}
          </span>
        )}
        {label}
      </button>
    )
  }

  function Board({ title, board, isEnemy }) {
    return (
      <section className="board">
        <div className="board-title">{title}</div>
        <div className="grid" role="grid" aria-label={title}>
          {Array.from({ length: BOARD_SIZE }).map((_, r) =>
            Array.from({ length: BOARD_SIZE }).map((__, c) =>
              renderCell({ board, isEnemy, r, c }),
            ),
          )}
        </div>
        <div className="legend">
          <div className="legend-item">
            <span className="swatch swatch-hit" /> Hit
          </div>
          <div className="legend-item">
            <span className="swatch swatch-miss" /> Miss
          </div>
          <div className="legend-item">
            <span className="swatch swatch-sunk" /> Sunk
          </div>
        </div>
      </section>
    )
  }

  return (
    <div className="app">
      <header className="header">
        <h1 className="title">Battleship vs AI</h1>
        {phase === 'battle' && !winner && (
          <div className={aiThinking ? 'turn turn-ai' : 'turn turn-player'}>
            {aiThinking ? 'AI thinking…' : 'Your turn'}
          </div>
        )}
        {pirateToast && (
          <div className={pirateToastFading ? 'toast toast-out' : 'toast'} role="status">
            {pirateToast}
          </div>
        )}
        <div className="controls">
          <button
            className="theme-toggle"
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
          </button>
          <div className="toggle">
            <span className="toggle-label">Orientation</span>
            <button
              className="toggle-button"
              onClick={() => setOrientation((o) => (o === 'H' ? 'V' : 'H'))}
              disabled={phase !== 'placement'}
              aria-label="Toggle ship orientation"
            >
              {orientation === 'H' ? 'Horizontal' : 'Vertical'}
            </button>
          </div>
          <button className="restart" onClick={restart}>
            Restart
          </button>
        </div>

        <div className="status" role="status">
          {status}
        </div>
        {winner && (
          <div className={`result ${winner === 'player' ? 'result-win' : 'result-lose'}`}>
            {winner === 'player' ? 'Victory' : 'Defeat'}
          </div>
        )}
      </header>

      <main className="main">
        <div className="boards">
          <Board title="Your Board" board={playerBoard} isEnemy={false} />
          <Board title="AI Board" board={aiBoard} isEnemy={true} />
        </div>

        <section className="info">
          <h2>How to Play</h2>
          <div className="howto">
            <div>
              <strong>1) Place ships</strong>
              <div>
                Use the Orientation toggle, then click your board to place ships of lengths{' '}
                {SHIP_LENGTHS.join(', ')}.
              </div>
            </div>
            <div>
              <strong>2) Fire</strong>
              <div>Once placement is done, click the AI board to fire. No repeat shots.</div>
            </div>
            <div>
              <strong>3) Win</strong>
              <div>Sink all AI ships before it sinks yours.</div>
            </div>
          </div>
        </section>
      </main>

      {winner && (
        <div className="overlay" role="dialog" aria-modal="true">
          <div className="modal">
            <div className="modal-title">{winner === 'player' ? 'Victory!' : 'Defeat!'}</div>
            <div className="modal-subtext">
              {winner === 'player'
                ? '🏴‍☠️ The seas be yours — the enemy fleet is scrapwood.'
                : '☠️ Yer fleet has sunk… but the tide always turns.'}
            </div>
            <button className="modal-primary" type="button" onClick={restart}>
              New battle
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
