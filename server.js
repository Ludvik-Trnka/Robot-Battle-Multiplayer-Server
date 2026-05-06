const express = require("express");
const fs = require("fs");
const http = require("http");
const cors = require("cors");
const path = require("path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 3000;
const clientPath = path.join(__dirname, "..", "client");

app.use(
  cors({
    origin: true
  })
);

if (fs.existsSync(clientPath)) {
  app.use(express.static(clientPath));
} else {
  app.get("/", (req, res) => {
    res.json({
      ok: true,
      service: "robot-battle-server",
      message: "Socket.IO server is running."
    });
  });
}

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

const io = new Server(server, {
  cors: {
    origin: true,
    methods: ["GET", "POST"]
  }
});

const canvas = { width: 1100, height: 620 };
const gravity = 900;

const robotTypes = [
  {
    id: "tank",
    name: "TANK-X",
    role: "Těžký robot",
    description: "Vydrží hodně zásahů, je pomalejší a dává silnější damage.",
    maxHp: 160,
    speed: 185,
    jumpForce: 390,
    cooldown: 0.45,
    bulletSpeed: 480,
    bulletDamage: 18,
    bulletCount: 1,
    spread: 0,
    bodyColor: "#7cff4d"
  },
  {
    id: "scout",
    name: "SCOUT-Z",
    role: "Lehký robot",
    description: "Je rychlý, skáče vysoko, ale má méně životů.",
    maxHp: 85,
    speed: 300,
    jumpForce: 520,
    cooldown: 0.22,
    bulletSpeed: 560,
    bulletDamage: 10,
    bulletCount: 1,
    spread: 0,
    bodyColor: "#00f6ff"
  },
  {
    id: "sniper",
    name: "SNIPER-V",
    role: "Dálkový robot",
    description: "Má rychlé projektily a velký zásah, ale střílí pomaleji.",
    maxHp: 95,
    speed: 235,
    jumpForce: 430,
    cooldown: 0.7,
    bulletSpeed: 880,
    bulletDamage: 28,
    bulletCount: 1,
    spread: 0,
    bodyColor: "#b47cff"
  },
  {
    id: "blaster",
    name: "BLASTER-Q",
    role: "Rozptylový robot",
    description: "Střílí tři projektily najednou a je nebezpečný na blízko.",
    maxHp: 110,
    speed: 245,
    jumpForce: 440,
    cooldown: 0.52,
    bulletSpeed: 520,
    bulletDamage: 9,
    bulletCount: 3,
    spread: 0.18,
    bodyColor: "#ff5bd2"
  }
];

const defaultRobot = robotTypes.find((robot) => robot.id === "scout");

const platforms = [
  { x: 0, y: 570, width: 1100, height: 50 },

  { x: 40, y: 510, width: 140, height: 18 },
  { x: 220, y: 460, width: 140, height: 18 },
  { x: 400, y: 510, width: 140, height: 18 },
  { x: 580, y: 460, width: 140, height: 18 },
  { x: 760, y: 510, width: 140, height: 18 },
  { x: 920, y: 460, width: 140, height: 18 },

  { x: 120, y: 400, width: 140, height: 18 },
  { x: 300, y: 350, width: 140, height: 18 },
  { x: 480, y: 400, width: 140, height: 18 },
  { x: 660, y: 350, width: 140, height: 18 },
  { x: 840, y: 400, width: 140, height: 18 },

  { x: 210, y: 290, width: 140, height: 18 },
  { x: 390, y: 240, width: 140, height: 18 },
  { x: 570, y: 290, width: 140, height: 18 },
  { x: 750, y: 240, width: 140, height: 18 },

  { x: 300, y: 180, width: 140, height: 18 },
  { x: 480, y: 130, width: 140, height: 18 },
  { x: 660, y: 180, width: 140, height: 18 }
];

const rooms = new Map();

function generateRoomId() {
  let id;
  do {
    id = Math.random().toString(36).slice(2, 8).toUpperCase();
  } while (rooms.has(id));
  return id;
}

function createRoom(roomId = generateRoomId()) {
  const room = {
    id: roomId,
    phase: "waiting", // waiting | playing | gameover
    players: {},
    bullets: [],
    winner: null,
    createdAt: Date.now(),
    lastActiveAt: Date.now()
  };

  rooms.set(room.id, room);
  return room;
}

function getActivePlayers(room) {
  return Object.values(room.players)
    .filter((p) => p.slot === 1 || p.slot === 2)
    .sort((a, b) => a.slot - b.slot);
}

function getPlayerBySlot(room, slot) {
  return getActivePlayers(room).find((p) => p.slot === slot);
}

function assignSlot(room) {
  const active = getActivePlayers(room);
  const slots = active.map((p) => p.slot);

  if (!slots.includes(1)) return 1;
  if (!slots.includes(2)) return 2;
  return null;
}

function createPlayer(socketId, slot) {
  const robot = defaultRobot;

  return {
    id: socketId,
    slot,
    isSpectator: false,
    x: slot === 1 ? 90 : 970,
    y: 400,
    spawnX: slot === 1 ? 90 : 970,
    spawnY: 400,
    width: 44,
    height: 54,
    vx: 0,
    vy: 0,
    dir: slot === 1 ? 1 : -1,
    onGround: false,
    cooldown: 0,
    hp: robot.maxHp,
    maxHp: robot.maxHp,
    speed: robot.speed,
    jumpForce: robot.jumpForce,
    bulletSpeed: robot.bulletSpeed,
    bulletDamage: robot.bulletDamage,
    bulletCount: robot.bulletCount,
    spread: robot.spread,
    bodyColor: robot.bodyColor,
    name: robot.name,
    role: robot.role,
    typeId: robot.id,
    cooldownTime: robot.cooldown,
    input: {
      left: false,
      right: false,
      jump: false,
      shoot: false
    }
  };
}

function resetPlayerForMatch(player) {
  const robot = defaultRobot;

  player.x = player.spawnX;
  player.y = player.spawnY;
  player.vx = 0;
  player.vy = 0;
  player.dir = player.slot === 1 ? 1 : -1;
  player.onGround = false;
  player.cooldown = 0;

  player.typeId = robot.id;
  player.name = robot.name;
  player.role = robot.role;
  player.bodyColor = robot.bodyColor;

  player.maxHp = robot.maxHp;
  player.hp = robot.maxHp;
  player.speed = robot.speed;
  player.jumpForce = robot.jumpForce;
  player.bulletSpeed = robot.bulletSpeed;
  player.bulletDamage = robot.bulletDamage;
  player.bulletCount = robot.bulletCount;
  player.spread = robot.spread;
  player.cooldownTime = robot.cooldown;
}

function startMatch(room) {
  const active = getActivePlayers(room);
  if (active.length < 2) {
    room.phase = "waiting";
    return;
  }

  for (const player of active) {
    resetPlayerForMatch(player);
  }

  room.bullets = [];
  room.winner = null;
  room.phase = "playing";
  room.lastActiveAt = Date.now();
}

function updatePhaseByOccupancy(room) {
  const active = getActivePlayers(room);

  if (active.length < 2) {
    room.phase = "waiting";
    room.winner = null;
    room.bullets = [];
    return;
  }

  if (room.phase === "waiting") {
    startMatch(room);
  }
}

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function spawnBullet(player, angleOffset) {
  return {
    x: player.dir === 1 ? player.x + player.width + 4 : player.x - 12,
    y: player.y + player.height / 2,
    vx: player.dir * player.bulletSpeed,
    vy: angleOffset * player.bulletSpeed,
    width: 12,
    height: 4,
    ownerId: player.id,
    damage: player.bulletDamage,
    color: player.bodyColor
  };
}

function updatePlayer(room, player, dt) {
  if (player.hp <= 0) return;

  player.vx = 0;

  if (player.input.left) {
    player.vx = -player.speed;
    player.dir = -1;
  }

  if (player.input.right) {
    player.vx = player.speed;
    player.dir = 1;
  }

  if (player.input.jump && player.onGround) {
    player.vy = -player.jumpForce;
    player.onGround = false;
  }

  player.vy += gravity * dt;

  const prevY = player.y;

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  player.x = Math.max(0, Math.min(canvas.width - player.width, player.x));
  player.onGround = false;

  for (const p of platforms) {
    const wasAbove = prevY + player.height <= p.y + 4;

    if (
      player.x + player.width > p.x &&
      player.x < p.x + p.width &&
      player.y + player.height >= p.y &&
      player.y + player.height <= p.y + p.height + 18 &&
      player.vy >= 0 &&
      wasAbove
    ) {
      player.y = p.y - player.height;
      player.vy = 0;
      player.onGround = true;
    }
  }

  if (player.y > canvas.height + 250) {
    player.hp = Math.max(0, player.hp - 15);
    player.x = player.spawnX;
    player.y = player.spawnY;
    player.vx = 0;
    player.vy = 0;
    player.dir = player.slot === 1 ? 1 : -1;

    if (player.hp <= 0) {
      finishGame(room, player.slot === 1 ? 2 : 1);
      return;
    }
  }

  if (player.cooldown > 0) {
    player.cooldown -= dt;
  }

  if (player.input.shoot && player.cooldown <= 0) {
    if (player.bulletCount === 1) {
      room.bullets.push(spawnBullet(player, 0));
    } else {
      room.bullets.push(spawnBullet(player, -player.spread));
      room.bullets.push(spawnBullet(player, 0));
      room.bullets.push(spawnBullet(player, player.spread));
    }

    player.cooldown = player.cooldownTime;
  }
}

function updateBullets(room, dt) {
  for (let i = room.bullets.length - 1; i >= 0; i--) {
    const b = room.bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    const owner = room.players[b.ownerId];
    if (!owner) {
      room.bullets.splice(i, 1);
      continue;
    }

    const target = getActivePlayers(room).find((p) => p.id !== b.ownerId);

    if (target && target.hp > 0 && rectsOverlap(b, target)) {
      target.hp = Math.max(0, target.hp - b.damage);
      room.bullets.splice(i, 1);

      if (target.hp <= 0) {
        finishGame(room, target.slot === 1 ? 2 : 1);
      }
      continue;
    }

    let hitPlatform = false;
    for (const p of platforms) {
      if (rectsOverlap(b, p)) {
        hitPlatform = true;
        break;
      }
    }

    if (
      hitPlatform ||
      b.x < -40 ||
      b.x > canvas.width + 40 ||
      b.y < -40 ||
      b.y > canvas.height + 40
    ) {
      room.bullets.splice(i, 1);
    }
  }
}

function finishGame(room, winnerSlot) {
  const winnerPlayer = getPlayerBySlot(room, winnerSlot);

  room.phase = "gameover";
  room.winner = {
    winnerSlot,
    message: winnerPlayer
      ? `${winnerPlayer.name} ovládl arénu.`
      : `Vyhrál Hráč ${winnerSlot}.`
  };
}

function publicState(room) {
  return {
    roomId: room.id,
    phase: room.phase,
    platforms,
    bullets: room.bullets,
    winner: room.winner,
    players: getActivePlayers(room).map((p) => ({
      id: p.id,
      slot: p.slot,
      x: p.x,
      y: p.y,
      width: p.width,
      height: p.height,
      dir: p.dir,
      hp: p.hp,
      maxHp: p.maxHp,
      typeId: p.typeId,
      bodyColor: p.bodyColor,
      name: p.name,
      role: p.role
    }))
  };
}

function broadcastState(room) {
  io.to(room.id).emit("state", publicState(room));
}

function getSocketRoom(socket) {
  const roomId = socket.data.roomId;
  if (!roomId) return null;
  return rooms.get(roomId) || null;
}

function leaveCurrentRoom(socket) {
  const room = getSocketRoom(socket);
  if (!room) return;

  delete room.players[socket.id];
  socket.leave(room.id);
  socket.data.roomId = null;

  if (Object.keys(room.players).length === 0) {
    rooms.delete(room.id);
    return;
  }

  updatePhaseByOccupancy(room);
  broadcastState(room);
}

function joinRoom(socket, room) {
  leaveCurrentRoom(socket);

  const slot = assignSlot(room);
  socket.join(room.id);
  socket.data.roomId = room.id;
  room.lastActiveAt = Date.now();

  if (slot === null) {
    room.players[socket.id] = {
      id: socket.id,
      isSpectator: true
    };
    socket.emit('roomJoined', { roomId: room.id, slot: null, isSpectator: true });
    socket.emit('spectator');
    socket.emit('serverMessage', 'Room je plna. Sledujes hru jako spectator.');
    broadcastState(room);
    return;
  }

  room.players[socket.id] = createPlayer(socket.id, slot);
  socket.emit('roomJoined', { roomId: room.id, slot, isSpectator: false });

  updatePhaseByOccupancy(room);
  broadcastState(room);
}

function findQuickPlayRoom() {
  for (const room of rooms.values()) {
    if (getActivePlayers(room).length < 2 && room.phase !== 'playing') {
      return room;
    }
  }

  return createRoom();
}

io.on('connection', (socket) => {
  socket.emit('serverMessage', 'Pripojeno k serveru. Vytvor room nebo se pripoj k existujici.');

  socket.on('createRoom', () => {
    joinRoom(socket, createRoom());
  });

  socket.on('quickPlay', () => {
    joinRoom(socket, findQuickPlayRoom());
  });

  socket.on('joinRoom', ({ roomId }) => {
    const normalizedRoomId = String(roomId || '').trim().toUpperCase();
    const room = rooms.get(normalizedRoomId);

    if (!room) {
      socket.emit('roomError', 'Room neexistuje nebo uz skoncila.');
      return;
    }

    joinRoom(socket, room);
  });

  socket.on('leaveRoom', () => {
    leaveCurrentRoom(socket);
  });

  socket.on('input', (input) => {
    const room = getSocketRoom(socket);
    if (!room) return;

    const player = room.players[socket.id];
    if (!player || player.isSpectator) return;
    if (room.phase !== 'playing') return;

    player.input.left = !!input.left;
    player.input.right = !!input.right;
    player.input.jump = !!input.jump;
    player.input.shoot = !!input.shoot;
  });

  socket.on('requestRestart', () => {
    const room = getSocketRoom(socket);
    if (!room) return;

    const player = room.players[socket.id];
    if (!player || player.isSpectator) return;

    const active = getActivePlayers(room);
    if (active.length < 2) return;
    startMatch(room);
    io.to(room.id).emit('serverMessage', 'Rematch startuje.');
    broadcastState(room);
  });

  socket.on('disconnect', () => {
    leaveCurrentRoom(socket);
  });
});

let lastTime = Date.now();

setInterval(() => {
  const now = Date.now();
  const dt = Math.min((now - lastTime) / 1000, 0.033);
  lastTime = now;

  for (const room of rooms.values()) {
    if (room.phase === 'playing') {
      const active = getActivePlayers(room);
      for (const player of active) {
        updatePlayer(room, player, dt);
      }
      updateBullets(room, dt);
      room.lastActiveAt = now;
    }

    broadcastState(room);
  }
}, 1000 / 60);
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
  console.log(`Friends on the same Wi-Fi can open http://YOUR_LOCAL_IP:${PORT}`);
});

