import './style.css';

const TILE_SIZE = 40; // 13x13 grid roughly for 520x520
const BOARD_SIZE = 13; // 13 * 40 = 520
const CANVAS_WIDTH = 520;
const CANVAS_HEIGHT = 520;

// Game State
let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D;
let gameState: 'start' | 'playing' | 'gameover' | 'victory' = 'start';
let lastTime = 0;

// Entities
interface Position { x: number; y: number; }
const Direction = { UP: 0, RIGHT: 1, DOWN: 2, LEFT: 3 } as const;
type Direction = typeof Direction[keyof typeof Direction];

interface Tank {
  pos: Position;
  dir: Direction;
  speed: number;
  isPlayer: boolean;
  color: string;
  width: number;
  height: number;
  cooldown: number;
  isAlive: boolean;
}

interface Bullet {
  pos: Position;
  dir: Direction;
  speed: number;
  isPlayer: boolean;
  active: boolean;
}

const BlockType = { EMPTY: 0, BRICK: 1, STEEL: 2, BASE: 3 } as const;
type BlockType = typeof BlockType[keyof typeof BlockType];
interface Block {
  type: BlockType;
  health?: number;
}

// Game Data
let player: Tank;
let enemies: Tank[] = [];
let bullets: Bullet[] = [];
let grid: Block[][] = [];
// let basePos = { x: 6, y: 12 };

// Input
const keys = {
  w: false, a: false, s: false, d: false,
  ArrowUp: false, ArrowLeft: false, ArrowDown: false, ArrowRight: false,
  Space: false
};

// Maps
const levelMap = [
  [0,0,0,0,0,0,0,0,0,0,0,0,0],
  [0,1,1,0,1,1,0,1,1,0,1,1,0],
  [0,1,1,0,1,1,0,1,1,0,1,1,0],
  [0,1,1,0,1,1,2,1,1,0,1,1,0],
  [0,1,1,0,1,1,0,1,1,0,1,1,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0],
  [0,1,1,0,2,0,0,0,2,0,1,1,0],
  [0,1,1,0,2,1,1,1,2,0,1,1,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0],
  [1,1,0,1,1,1,0,1,1,1,0,1,1],
  [0,0,0,0,0,0,0,0,0,0,0,0,0],
  [0,1,1,0,0,1,1,1,0,0,1,1,0],
  [0,1,1,0,0,1,3,1,0,0,1,1,0]
];

function init() {
  canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
  ctx = canvas.getContext('2d')!;

  // Event Listeners
  window.addEventListener('keydown', (e) => {
    if (e.key === ' ') keys.Space = true;
    if (e.key.toLowerCase() === 'w' || e.key === 'ArrowUp') keys.w = keys.ArrowUp = true;
    if (e.key.toLowerCase() === 'a' || e.key === 'ArrowLeft') keys.a = keys.ArrowLeft = true;
    if (e.key.toLowerCase() === 's' || e.key === 'ArrowDown') keys.s = keys.ArrowDown = true;
    if (e.key.toLowerCase() === 'd' || e.key === 'ArrowRight') keys.d = keys.ArrowRight = true;
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === ' ') keys.Space = false;
    if (e.key.toLowerCase() === 'w' || e.key === 'ArrowUp') keys.w = keys.ArrowUp = false;
    if (e.key.toLowerCase() === 'a' || e.key === 'ArrowLeft') keys.a = keys.ArrowLeft = false;
    if (e.key.toLowerCase() === 's' || e.key === 'ArrowDown') keys.s = keys.ArrowDown = false;
    if (e.key.toLowerCase() === 'd' || e.key === 'ArrowRight') keys.d = keys.ArrowRight = false;
  });

  document.getElementById('start-btn')?.addEventListener('click', startGame);
  document.getElementById('restart-btn')?.addEventListener('click', startGame);
  document.getElementById('next-level-btn')?.addEventListener('click', startGame);

  requestAnimationFrame(gameLoop);
}

function startGame() {
  document.getElementById('start-btn')?.blur();
  document.getElementById('restart-btn')?.blur();
  document.getElementById('next-level-btn')?.blur();

  document.getElementById('start-screen')?.classList.add('hidden');
  document.getElementById('game-over-screen')?.classList.add('hidden');
  document.getElementById('victory-screen')?.classList.add('hidden');

  player = {
    pos: { x: 4 * TILE_SIZE, y: 12 * TILE_SIZE },
    dir: Direction.UP,
    speed: 150, // pixels per second
    isPlayer: true,
    color: '#ffcc00',
    width: TILE_SIZE - 4,
    height: TILE_SIZE - 4,
    cooldown: 0,
    isAlive: true
  };

  enemies = [
    createEnemy(0, 0),
    createEnemy(6 * TILE_SIZE, 0),
    createEnemy(12 * TILE_SIZE, 0)
  ];

  bullets = [];
  
  // Load Map
  grid = [];
  for (let y = 0; y < BOARD_SIZE; y++) {
    grid[y] = [];
    for (let x = 0; x < BOARD_SIZE; x++) {
      let type: BlockType = BlockType.EMPTY;
      let mapVal = levelMap[y] ? levelMap[y][x] : 0;
      if (mapVal === 1) type = BlockType.BRICK;
      if (mapVal === 2) type = BlockType.STEEL;
      if (mapVal === 3) type = BlockType.BASE; // For simplicity, a 3x3 block is base but let's just make it center
      grid[y][x] = { type, health: type === BlockType.BRICK ? 1 : undefined };
    }
  }
  // Setup actual base
  grid[12][6] = { type: BlockType.BASE, health: 1 };

  gameState = 'playing';
  lastTime = performance.now();
}

function createEnemy(x: number, y: number): Tank {
  return {
    pos: { x, y },
    dir: Direction.DOWN,
    speed: 100,
    isPlayer: false,
    color: '#dd0000',
    width: TILE_SIZE - 4,
    height: TILE_SIZE - 4,
    cooldown: 0,
    isAlive: true
  };
}

function update(dt: number) {
  if (gameState !== 'playing') return;

  // Player input
  let moveDir: Direction | -1 = -1;
  if (keys.w || keys.ArrowUp) moveDir = Direction.UP;
  else if (keys.s || keys.ArrowDown) moveDir = Direction.DOWN;
  else if (keys.a || keys.ArrowLeft) moveDir = Direction.LEFT;
  else if (keys.d || keys.ArrowRight) moveDir = Direction.RIGHT;

  if (moveDir !== -1 && player.isAlive) {
    player.dir = moveDir;
    moveTank(player, dt);
  }

  if (keys.Space && player.cooldown <= 0 && player.isAlive) {
    shoot(player);
    player.cooldown = 0.5; // 0.5s cooldown
  }
  if (player.cooldown > 0) player.cooldown -= dt;

  // Enemy logic
  enemies.forEach(enemy => {
    if (!enemy.isAlive) return;
    
    // Simple AI: Move forward, occasionally change dir, occasionally shoot
    if (Math.random() < 0.02) {
      enemy.dir = Math.floor(Math.random() * 4) as Direction;
    }
    moveTank(enemy, dt);

    if (enemy.cooldown <= 0 && Math.random() < 0.05) {
      shoot(enemy);
      enemy.cooldown = 1.0;
    }
    if (enemy.cooldown > 0) enemy.cooldown -= dt;
  });

  // Bullet logic
  for (let i = bullets.length - 1; i >= 0; i--) {
    let b = bullets[i];
    if (!b.active) {
      bullets.splice(i, 1);
      continue;
    }

    // Move bullet
    let dist = b.speed * dt;
    if (b.dir === Direction.UP) b.pos.y -= dist;
    if (b.dir === Direction.DOWN) b.pos.y += dist;
    if (b.dir === Direction.LEFT) b.pos.x -= dist;
    if (b.dir === Direction.RIGHT) b.pos.x += dist;

    // Check collisions
    // Bounds
    if (b.pos.x < 0 || b.pos.x > CANVAS_WIDTH || b.pos.y < 0 || b.pos.y > CANVAS_HEIGHT) {
      b.active = false;
      continue;
    }

    // Grid collisions
    let gridX = Math.floor(b.pos.x / TILE_SIZE);
    let gridY = Math.floor(b.pos.y / TILE_SIZE);
    if (gridX >= 0 && gridX < BOARD_SIZE && gridY >= 0 && gridY < BOARD_SIZE) {
      let block = grid[gridY][gridX];
      if (block.type === BlockType.BRICK) {
        block.type = BlockType.EMPTY; // Destroy brick
        b.active = false;
        continue;
      } else if (block.type === BlockType.STEEL) {
        b.active = false; // Steel stops bullet but doesn't break
        continue;
      } else if (block.type === BlockType.BASE) {
        gameOver(); // Base destroyed
        b.active = false;
        continue;
      }
    }

    // Tank collisions
    if (b.isPlayer) {
      enemies.forEach(e => {
        if (e.isAlive && checkCollision(b.pos.x, b.pos.y, 4, 4, e.pos.x, e.pos.y, e.width, e.height)) {
          e.isAlive = false;
          b.active = false;
        }
      });
    } else {
      if (player.isAlive && checkCollision(b.pos.x, b.pos.y, 4, 4, player.pos.x, player.pos.y, player.width, player.height)) {
        player.isAlive = false;
        b.active = false;
        gameOver();
      }
    }
  }

  // Check Win condition
  if (enemies.every(e => !e.isAlive)) {
    gameState = 'victory';
    document.getElementById('victory-screen')?.classList.remove('hidden');
  }
}

function moveTank(tank: Tank, dt: number) {
  let speed = tank.speed * dt;
  let newX = tank.pos.x;
  let newY = tank.pos.y;

  if (tank.dir === Direction.UP) newY -= speed;
  if (tank.dir === Direction.DOWN) newY += speed;
  if (tank.dir === Direction.LEFT) newX -= speed;
  if (tank.dir === Direction.RIGHT) newX += speed;

  // Bounds check
  if (newX < 0) newX = 0;
  if (newX > CANVAS_WIDTH - tank.width) newX = CANVAS_WIDTH - tank.width;
  if (newY < 0) newY = 0;
  if (newY > CANVAS_HEIGHT - tank.height) newY = CANVAS_HEIGHT - tank.height;

  // Simple Block collision check (corners)
  if (!isCollidingWithMap(newX, newY, tank.width, tank.height)) {
    tank.pos.x = newX;
    tank.pos.y = newY;
  }
}

function isCollidingWithMap(x: number, y: number, w: number, h: number) {
  const points = [
    {x: x, y: y}, {x: x+w, y: y}, {x: x, y: y+h}, {x: x+w, y: y+h}
  ];

  for (let p of points) {
    let gx = Math.floor(p.x / TILE_SIZE);
    let gy = Math.floor(p.y / TILE_SIZE);
    if (gx >= 0 && gx < BOARD_SIZE && gy >= 0 && gy < BOARD_SIZE) {
      if (grid[gy][gx].type !== BlockType.EMPTY) return true;
    }
  }
  return false;
}

function checkCollision(x1: number, y1: number, w1: number, h1: number, x2: number, y2: number, w2: number, h2: number) {
  return x1 < x2 + w2 && x1 + w1 > x2 && y1 < y2 + h2 && y1 + h1 > y2;
}

function shoot(tank: Tank) {
  let bPos = { x: tank.pos.x + tank.width / 2, y: tank.pos.y + tank.height / 2 };
  bullets.push({
    pos: bPos,
    dir: tank.dir,
    speed: 300,
    isPlayer: tank.isPlayer,
    active: true
  });
}

function gameOver() {
  gameState = 'gameover';
  document.getElementById('game-over-screen')?.classList.remove('hidden');
}

function draw() {
  // Clear
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  if (gameState === 'start') return;

  // Draw Map
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      let block = grid[y][x];
      if (block.type === BlockType.BRICK) {
        ctx.fillStyle = '#b22222'; // Firebrick
        ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        // Add brick pattern
        ctx.fillStyle = '#8b1a1a';
        ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE + 10, TILE_SIZE, 2);
        ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE + 20, TILE_SIZE, 2);
        ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE + 30, TILE_SIZE, 2);
        ctx.fillRect(x * TILE_SIZE + 10, y * TILE_SIZE, 2, 10);
        ctx.fillRect(x * TILE_SIZE + 30, y * TILE_SIZE + 10, 2, 10);
      } else if (block.type === BlockType.STEEL) {
        ctx.fillStyle = '#cccccc';
        ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x * TILE_SIZE + 2, y * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      } else if (block.type === BlockType.BASE) {
        ctx.fillStyle = '#00ff00'; // Base color
        ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#008800'; // Eagle symbol (simple)
        ctx.beginPath();
        ctx.moveTo(x * TILE_SIZE + 20, y * TILE_SIZE + 10);
        ctx.lineTo(x * TILE_SIZE + 30, y * TILE_SIZE + 30);
        ctx.lineTo(x * TILE_SIZE + 10, y * TILE_SIZE + 30);
        ctx.fill();
      }
    }
  }

  // Draw Tanks
  [player, ...enemies].forEach(t => {
    if (!t.isAlive) return;

    ctx.save();
    ctx.translate(t.pos.x + t.width / 2, t.pos.y + t.height / 2);
    
    // Rotate based on direction
    let angle = 0;
    if (t.dir === Direction.RIGHT) angle = Math.PI / 2;
    if (t.dir === Direction.DOWN) angle = Math.PI;
    if (t.dir === Direction.LEFT) angle = -Math.PI / 2;
    ctx.rotate(angle);

    // Draw simple tank
    ctx.fillStyle = t.color;
    ctx.fillRect(-t.width/2, -t.height/2, t.width, t.height); // Body
    
    ctx.fillStyle = '#555'; // Treads
    ctx.fillRect(-t.width/2 - 2, -t.height/2, 4, t.height);
    ctx.fillRect(t.width/2 - 2, -t.height/2, 4, t.height);

    ctx.fillStyle = '#333'; // Gun
    ctx.fillRect(-2, -t.height/2 - 10, 4, 15);

    ctx.restore();
  });

  // Draw Bullets
  ctx.fillStyle = '#fff';
  bullets.forEach(b => {
    if (b.active) {
      ctx.beginPath();
      ctx.arc(b.pos.x, b.pos.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function gameLoop(time: number) {
  let dt = (time - lastTime) / 1000;
  lastTime = time;

  update(dt);
  draw();

  requestAnimationFrame(gameLoop);
}

// Start
init();
