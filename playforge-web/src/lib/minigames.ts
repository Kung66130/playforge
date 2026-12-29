import type { BuildType } from "./types";

interface MiniGameSpec {
  slug: string;
  title: string;
  subtitle: string;
  themeColor: string;
  accentColor: string;
  mode: "dodge" | "constellation" | "turret" | "tactics" | "kitchen";
  controlsHint: string;
}

const SPECS: Record<string, MiniGameSpec> = {
  "ember-knight-genesis": {
    slug: "ember-knight-genesis",
    title: "อัศวินเตาหลอม: ปฐมบท",
    subtitle: "หลบลูกไฟแมกมาและเก็บแกนพลังงานเตาหลอม (WASD / ลูกศร / ลากเมาส์)",
    themeColor: "#FF812E",
    accentColor: "#FBBF24",
    mode: "dodge",
    controlsHint: "WASD / ลูกศร หรือเลื่อนเมาส์/นิ้วเพื่อบังคับอัศวิน • Space เพื่อแดชอมตะชั่วคราว",
  },
  "starpath-siam-chronicles": {
    slug: "starpath-siam-chronicles",
    title: "เส้นทางแสงดาว: ลำนำสยาม",
    subtitle: "คลิกจุดแสงดาวเพื่อจุดไฟครบทุกดวงในตาราง (ปริศนากลุ่มดาว)",
    themeColor: "#38BDF8",
    accentColor: "#FF812E",
    mode: "constellation",
    controlsHint: "คลิกที่ดวงดาวเพื่อสลับสถานะดวงนั้นและดาวข้างเคียง ทำให้ครบทุกดวงเพื่อผ่านด่าน",
  },
  "mecha-depot-2099": {
    slug: "mecha-depot-2099",
    title: "โกดังจักรกล 2099",
    subtitle: "เล็งและยิงสกัดโดรนบุกรุกก่อนพุ่งชนแกนพลังงานกลางโกดัง",
    themeColor: "#F97316",
    accentColor: "#22D3EE",
    mode: "turret",
    controlsHint: "เลื่อนเมาส์เพื่อเล็ง คลิกซ้ายหรือกด Space เพื่อยิงคลื่นพลังงาน",
  },
  "sky-spire-tactics": {
    slug: "sky-spire-tactics",
    title: "หอคอยเมฆา: ศึกสายลม",
    subtitle: "เกมวางแผนผลัดเดินบนเกาะลอยฟ้า — เคลื่อนทัพยึดแท่นสายลมและโจมตีศัตรู",
    themeColor: "#60A5FA",
    accentColor: "#FF812E",
    mode: "tactics",
    controlsHint: "คลิกช่องสีฟ้าเพื่อเดิน หรือคลิกศัตรูสีแดงในระยะประชิดเพื่อโจมตี",
  },
  "bangkok-midnight-kitchen": {
    slug: "bangkok-midnight-kitchen",
    title: "ครัวราตรีบางกอก",
    subtitle: "กดปรุงและเสิร์ฟเมนูให้ตรงออเดอร์ลูกค้าก่อนแถบความอดทนหมด",
    themeColor: "#FB923C",
    accentColor: "#34D399",
    mode: "kitchen",
    controlsHint: "คลิกปุ่มเมนู (หรือกดเลข 1-4) ให้ตรงกับออเดอร์ที่อยู่ด้านหน้าสุด",
  },
};

/**
 * Generates a self-contained HTML5 Canvas mini-game bundle (zero external network fetches)
 * designed to run inside Playforge's opaque-origin sandboxed iframe.
 */
export function buildPlayableHtmlGame(
  slug: string,
  buildType: BuildType,
  version: string
): string {
  const spec = SPECS[slug] ?? SPECS["ember-knight-genesis"];
  const isDemo = buildType === "demo";
  const badgeText = isDemo ? `DEMO v${version} • จำกัด 45 วินาที / ด่าน 1` : `FULL EDITION v${version} • ปลดล็อกครบทุกด่าน`;

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${spec.title} (${isDemo ? "Demo" : "Full"})</title>
  <style>
    * { box-sizing: border-box; user-select: none; }
    body {
      margin: 0;
      background: #0c0e13;
      color: #f5f6f8;
      font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      min-height: 100vh;
      padding: 12px;
      overflow: hidden;
    }
    .topbar {
      width: 100%;
      max-width: 820px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      justify-content: space-between;
      background: #171b22;
      border: 1px solid #2b313e;
      border-radius: 12px;
      padding: 10px 14px;
    }
    .title { font-weight: 700; font-size: 15px; display: flex; align-items: center; gap: 8px; }
    .badge {
      font-size: 11px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 999px;
      background: ${isDemo ? "#3b2a14" : "#123426"};
      color: ${isDemo ? "#ffb066" : "#4ade80"};
      border: 1px solid ${isDemo ? "#ff812e" : "#22c55e"};
    }
    .hud { display: flex; gap: 14px; font-size: 13px; font-variant-numeric: tabular-nums; }
    .hud b { color: ${spec.themeColor}; }
    .stage-wrap {
      position: relative;
      width: 100%;
      max-width: 820px;
      aspect-ratio: 16 / 9;
      margin: 10px 0;
      border-radius: 14px;
      overflow: hidden;
      border: 1px solid #2b313e;
      background: #111318;
      box-shadow: 0 18px 40px rgba(0,0,0,0.45);
    }
    canvas { width: 100%; height: 100%; display: block; cursor: crosshair; }
    .overlay {
      position: absolute;
      inset: 0;
      background: rgba(12, 14, 19, 0.88);
      display: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 20px;
      gap: 12px;
    }
    .overlay.visible { display: flex; }
    .btn {
      background: #ff812e;
      color: #111318;
      border: 0;
      border-radius: 10px;
      padding: 10px 20px;
      font-weight: 700;
      font-size: 14px;
      cursor: pointer;
    }
    .btn:hover { background: #ff9852; }
    .kitchen-bar {
      display: ${spec.mode === "kitchen" ? "flex" : "none"};
      gap: 8px;
      flex-wrap: wrap;
      justify-content: center;
      margin-bottom: 6px;
    }
    .dish-btn {
      background: #20242c;
      color: #f5f6f8;
      border: 1px solid #384052;
      border-radius: 10px;
      padding: 8px 14px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .dish-btn:hover { border-color: #ff812e; color: #ff812e; }
    .footer {
      width: 100%;
      max-width: 820px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      color: #9ba3b4;
    }
    .sandbox-pill {
      color: #4ade80;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="topbar">
    <div class="title">
      <span>${spec.title}</span>
      <span class="badge">${badgeText}</span>
    </div>
    <div class="hud">
      <span>คะแนน: <b id="score">0</b></span>
      <span>ด่าน: <b id="level">1</b></span>
      <span>พลัง: <b id="hp">3</b></span>
      <span id="timerWrap">${isDemo ? 'เวลาเดโม: <b id="timer">45</b>s' : 'โหมด: <b>ไม่จำกัดเวลา</b>'}</span>
    </div>
  </div>

  <div class="stage-wrap">
    <canvas id="game" width="800" height="450"></canvas>
    <div id="overlay" class="overlay">
      <h2 id="ovTitle" style="margin:0;font-size:24px;color:#ff812e;">พร้อมเล่นแล้ว!</h2>
      <p id="ovBody" style="margin:0;max-width:480px;color:#d0d5df;font-size:14px;">${spec.subtitle}</p>
      <button id="restartBtn" class="btn">เล่นอีกครั้ง</button>
    </div>
  </div>

  <div class="kitchen-bar" id="kitchenBar">
    <button class="dish-btn" data-dish="0">1. ผัดไทยกุ้งสด</button>
    <button class="dish-btn" data-dish="1">2. กะเพราหมูกรอบ</button>
    <button class="dish-btn" data-dish="2">3. ต้มยำน้ำข้น</button>
    <button class="dish-btn" data-dish="3">4. ข้าวเหนียวมะม่วง</button>
  </div>

  <div class="footer">
    <span>${spec.controlsHint}</span>
    <span id="sandboxStatus" class="sandbox-pill">กำลังตรวจสอบ Sandbox...</span>
  </div>

  <script>
    (function () {
      // Prove opaque-origin sandbox isolation safely
      const sbEl = document.getElementById('sandboxStatus');
      let cookieBlocked = false;
      let parentBlocked = false;
      try {
        const c = document.cookie;
        cookieBlocked = !c || !c.includes('pf_session');
      } catch (e) {
        cookieBlocked = true;
      }
      try {
        void window.parent.document.cookie;
      } catch (e) {
        parentBlocked = true;
      }
      const originLabel = window.origin === 'null' ? 'opaque(null)' : window.origin;
      sbEl.textContent = (cookieBlocked && parentBlocked)
        ? '🔒 Sandbox แยกสิทธิ์สมบูรณ์ (' + originLabel + ' • อ่านคุกกี้ร้านไม่ได้)'
        : '⚠️ Origin: ' + originLabel;
      window.__PLAYFORGE_SANDBOX_CHECK__ = { origin: originLabel, cookieBlocked, parentBlocked };

      const IS_DEMO = ${isDemo ? "true" : "false"};
      const MODE = ${JSON.stringify(spec.mode)};
      const THEME = ${JSON.stringify(spec.themeColor)};
      const ACCENT = ${JSON.stringify(spec.accentColor)};

      const canvas = document.getElementById('game');
      const ctx = canvas.getContext('2d');
      const scoreEl = document.getElementById('score');
      const levelEl = document.getElementById('level');
      const hpEl = document.getElementById('hp');
      const timerEl = document.getElementById('timer');
      const overlay = document.getElementById('overlay');
      const ovTitle = document.getElementById('ovTitle');
      const ovBody = document.getElementById('ovBody');
      const restartBtn = document.getElementById('restartBtn');

      let score = 0;
      let level = 1;
      let hp = IS_DEMO ? 3 : 5;
      let demoSecondsLeft = 45;
      let running = true;
      let lastTime = performance.now();
      let timerAcc = 0;

      function syncHud() {
        scoreEl.textContent = String(score);
        levelEl.textContent = String(level);
        hpEl.textContent = String(hp);
        if (timerEl) timerEl.textContent = String(Math.max(0, Math.ceil(demoSecondsLeft)));
      }

      function endGame(title, body) {
        running = false;
        ovTitle.textContent = title;
        ovBody.textContent = body;
        overlay.classList.add('visible');
      }

      // ---------------- MODE 1: DODGE & FORGE-STRIKE (Ember Knight) ----------------
      const keys = {};
      const player = { x: 400, y: 225, r: 16, dashCd: 0, dashTimer: 0 };
      let orbs = [];
      let hazards = [];

      function initDodge() {
        player.x = 400; player.y = 225; player.dashCd = 0; player.dashTimer = 0;
        orbs = [{ x: 180, y: 120, r: 11 }, { x: 640, y: 320, r: 11 }];
        hazards = [];
        for (let i = 0; i < 6; i++) spawnHazard();
      }

      function spawnHazard() {
        const side = Math.floor(Math.random() * 4);
        let x = 0, y = 0;
        if (side === 0) { x = Math.random() * 800; y = -20; }
        else if (side === 1) { x = 820; y = Math.random() * 450; }
        else if (side === 2) { x = Math.random() * 800; y = 470; }
        else { x = -20; y = Math.random() * 450; }
        const angle = Math.atan2(player.y - y, player.x - x) + (Math.random() - 0.5) * 0.5;
        const speed = 110 + level * 22 + Math.random() * 55;
        hazards.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 10 });
      }

      // ---------------- MODE 2: CONSTELLATION PUZZLE (Starpath) ----------------
      let gridSize = 3;
      let grid = [];
      function initConstellation() {
        gridSize = IS_DEMO ? 3 : Math.min(5, 2 + level);
        grid = Array.from({ length: gridSize }, () => Array(gridSize).fill(true));
        // Scramble with guaranteed solvable toggles
        for (let i = 0; i < gridSize * 2 + 1; i++) {
          toggleCell(Math.floor(Math.random() * gridSize), Math.floor(Math.random() * gridSize), false);
        }
      }
      function toggleCell(r, c, checkWin) {
        const dirs = [[0,0],[1,0],[-1,0],[0,1],[0,-1]];
        for (const [dr, dc] of dirs) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < gridSize && nc >= 0 && nc < gridSize) {
            grid[nr][nc] = !grid[nr][nc];
          }
        }
        if (checkWin) {
          score += 10;
          const allLit = grid.every(row => row.every(Boolean));
          if (allLit) {
            score += 150 * level;
            if (IS_DEMO && level >= 1) {
              endGame('ผ่านด่านเดโมแล้ว!', 'คุณไขกลุ่มดาวสำเร็จได้ ' + score + ' คะแนน — ซื้อเกมเต็มเพื่อปลดล็อกด่าน 4x4 และ 5x5 ไม่จำกัด');
            } else {
              level += 1;
              initConstellation();
            }
          }
          syncHud();
        }
      }

      // ---------------- MODE 3: TURRET DEFENSE (Mecha Depot 2099) ----------------
      let aim = { x: 400, y: 120 };
      let bullets = [];
      let drones = [];
      let droneSpawnAcc = 0;
      function initTurret() {
        bullets = [];
        drones = [];
        droneSpawnAcc = 0;
      }

      // ---------------- MODE 4: TACTICAL GRID (Sky Spire Tactics) ----------------
      let heroPos = { r: 2, c: 1 };
      let enemies = [];
      function initTactics() {
        heroPos = { r: 2, c: 1 };
        enemies = [
          { r: 1, c: 5, hp: 2 },
          { r: 3, c: 6, hp: 2 },
        ];
        if (!IS_DEMO) enemies.push({ r: 2, c: 7, hp: 3 });
      }

      // ---------------- MODE 5: MIDNIGHT KITCHEN ----------------
      const DISH_NAMES = ['ผัดไทยกุ้งสด', 'กะเพราหมูกรอบ', 'ต้มยำน้ำข้น', 'ข้าวเหนียวมะม่วง'];
      const DISH_COLORS = ['#fb923c', '#f87171', '#facc15', '#34d399'];
      let orders = [];
      let orderSpawnAcc = 0;
      function initKitchen() {
        orders = [
          { dish: Math.floor(Math.random() * 4), patience: 12, maxPatience: 12 },
          { dish: Math.floor(Math.random() * 4), patience: 14, maxPatience: 14 },
        ];
        orderSpawnAcc = 0;
      }
      function serveDish(dishIdx) {
        if (!running || MODE !== 'kitchen' || orders.length === 0) return;
        if (orders[0].dish === dishIdx) {
          score += 50 + Math.round(orders[0].patience * 5);
          orders.shift();
          if (score >= level * 300) {
            if (IS_DEMO && level >= 1) {
              endGame('จบรอบครัวเดโม!', 'เสิร์ฟไวมาก! ทำคะแนนได้ ' + score + ' — ซื้อเวอร์ชันเต็มเพื่อปลดล็อกกะดึกและเมนูพิเศษ');
              syncHud();
              return;
            }
            level += 1;
          }
          if (orders.length < 2) {
            orders.push({ dish: Math.floor(Math.random() * 4), patience: Math.max(6, 13 - level), maxPatience: Math.max(6, 13 - level) });
          }
        } else {
          hp -= 1;
          if (hp <= 0) endGame('ลูกค้าหนีหมดร้าน!', 'เสิร์ฟผิดเมนูหลายครั้ง คะแนนรวม ' + score);
        }
        syncHud();
      }

      document.querySelectorAll('.dish-btn').forEach(btn => {
        btn.addEventListener('click', () => serveDish(Number(btn.dataset.dish)));
      });

      function resetAll() {
        score = 0;
        level = 1;
        hp = IS_DEMO ? 3 : 5;
        demoSecondsLeft = 45;
        running = true;
        overlay.classList.remove('visible');
        if (MODE === 'dodge') initDodge();
        else if (MODE === 'constellation') initConstellation();
        else if (MODE === 'turret') initTurret();
        else if (MODE === 'tactics') initTactics();
        else if (MODE === 'kitchen') initKitchen();
        syncHud();
      }

      restartBtn.addEventListener('click', resetAll);

      window.addEventListener('keydown', (e) => {
        keys[e.key.toLowerCase()] = true;
        if (MODE === 'dodge' && e.code === 'Space' && player.dashCd <= 0) {
          player.dashTimer = 0.25;
          player.dashCd = 1.6;
        }
        if (MODE === 'turret' && e.code === 'Space') fireBullet();
        if (MODE === 'kitchen' && ['1','2','3','4'].includes(e.key)) serveDish(Number(e.key) - 1);
      });
      window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

      function getCanvasCoords(evt) {
        const rect = canvas.getBoundingClientRect();
        return {
          x: ((evt.clientX - rect.left) / rect.width) * 800,
          y: ((evt.clientY - rect.top) / rect.height) * 450,
        };
      }

      function fireBullet() {
        if (!running) return;
        const angle = Math.atan2(aim.y - 225, aim.x - 400);
        bullets.push({ x: 400, y: 225, vx: Math.cos(angle) * 460, vy: Math.sin(angle) * 460 });
      }

      canvas.addEventListener('mousemove', (e) => {
        const pt = getCanvasCoords(e);
        aim = pt;
        if (MODE === 'dodge' && e.buttons === 1) {
          player.x += (pt.x - player.x) * 0.2;
          player.y += (pt.y - player.y) * 0.2;
        }
      });

      canvas.addEventListener('mousedown', (e) => {
        if (!running) return;
        const pt = getCanvasCoords(e);
        if (MODE === 'turret') {
          aim = pt;
          fireBullet();
        } else if (MODE === 'constellation') {
          const cellSize = 300 / gridSize;
          const startX = 400 - 150;
          const startY = 225 - 150;
          const c = Math.floor((pt.x - startX) / cellSize);
          const r = Math.floor((pt.y - startY) / cellSize);
          if (r >= 0 && r < gridSize && c >= 0 && c < gridSize) {
            toggleCell(r, c, true);
          }
        } else if (MODE === 'tactics') {
          const c = Math.floor((pt.x - 80) / 80);
          const r = Math.floor((pt.y - 65) / 80);
          if (r >= 0 && r < 4 && c >= 0 && c < 8) {
            const dist = Math.abs(r - heroPos.r) + Math.abs(c - heroPos.c);
            const enemyIdx = enemies.findIndex(en => en.r === r && en.c === c);
            if (enemyIdx >= 0 && dist === 1) {
              enemies[enemyIdx].hp -= 1;
              score += 60;
              if (enemies[enemyIdx].hp <= 0) {
                enemies.splice(enemyIdx, 1);
                score += 120;
              }
            } else if (enemyIdx === -1 && dist <= 2) {
              heroPos = { r, c };
            }
            // Enemy step
            for (const en of enemies) {
              const ed = Math.abs(en.r - heroPos.r) + Math.abs(en.c - heroPos.c);
              if (ed === 1) {
                hp -= 1;
              } else {
                if (en.c > heroPos.c) en.c -= 1;
                else if (en.c < heroPos.c) en.c += 1;
                else if (en.r > heroPos.r) en.r -= 1;
                else if (en.r < heroPos.r) en.r += 1;
              }
            }
            if (hp <= 0) endGame('ทัพพ่ายแพ้!', 'คะแนนกลยุทธ์รวม ' + score);
            else if (enemies.length === 0) {
              if (IS_DEMO) {
                endGame('ยึดหอคอยเดโมสำเร็จ!', 'คะแนนรวม ' + score + ' — ซื้อเวอร์ชันเต็มบน Windows เพื่อเล่นแคมเปญครบ 20 ฉาก');
              } else {
                level += 1;
                initTactics();
              }
            }
            syncHud();
          }
        }
      });

      function tick(now) {
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        if (running) {
          if (IS_DEMO) {
            demoSecondsLeft -= dt;
            timerAcc += dt;
            if (timerAcc >= 0.25) { timerAcc = 0; syncHud(); }
            if (demoSecondsLeft <= 0) {
              endGame('หมดเวลาทดลองเล่นเดโม (45 วินาที)', 'คุณทำได้ ' + score + ' คะแนน — ปลดล็อกเวอร์ชันเต็มที่หน้าร้าน Playforge เพื่อเล่นต่อไม่จำกัด!');
            }
          }

          if (MODE === 'dodge') {
            const spd = player.dashTimer > 0 ? 440 : 250;
            if (keys['arrowup'] || keys['w']) player.y -= spd * dt;
            if (keys['arrowdown'] || keys['s']) player.y += spd * dt;
            if (keys['arrowleft'] || keys['a']) player.x -= spd * dt;
            if (keys['arrowright'] || keys['d']) player.x += spd * dt;
            player.x = Math.max(20, Math.min(780, player.x));
            player.y = Math.max(20, Math.min(430, player.y));
            if (player.dashTimer > 0) player.dashTimer -= dt;
            if (player.dashCd > 0) player.dashCd -= dt;

            for (const o of orbs) {
              if (Math.hypot(player.x - o.x, player.y - o.y) < player.r + o.r) {
                score += 100;
                o.x = 60 + Math.random() * 680;
                o.y = 60 + Math.random() * 330;
                if (score >= level * 400) {
                  level += 1;
                  spawnHazard();
                }
                syncHud();
              }
            }
            for (const h of hazards) {
              h.x += h.vx * dt;
              h.y += h.vy * dt;
              if (h.x < -30 || h.x > 830 || h.y < -30 || h.y > 480) {
                h.x = Math.random() * 800;
                h.y = h.y > 225 ? -15 : 465;
              }
              if (player.dashTimer <= 0 && Math.hypot(player.x - h.x, player.y - h.y) < player.r + h.r) {
                hp -= 1;
                h.x = -25;
                syncHud();
                if (hp <= 0) endGame('เกราะเตาหลอมแตก!', 'คุณเก็บคะแนนได้ ' + score + ' คะแนน (ด่าน ' + level + ')');
              }
            }
          } else if (MODE === 'turret') {
            droneSpawnAcc += dt;
            if (droneSpawnAcc > Math.max(0.45, 1.3 - level * 0.12)) {
              droneSpawnAcc = 0;
              const angle = Math.random() * Math.PI * 2;
              drones.push({
                x: 400 + Math.cos(angle) * 430,
                y: 225 + Math.sin(angle) * 260,
                speed: 65 + level * 15,
              });
            }
            bullets = bullets.filter(b => {
              b.x += b.vx * dt; b.y += b.vy * dt;
              return b.x > 0 && b.x < 800 && b.y > 0 && b.y < 450;
            });
            for (let i = drones.length - 1; i >= 0; i--) {
              const d = drones[i];
              const ang = Math.atan2(225 - d.y, 400 - d.x);
              d.x += Math.cos(ang) * d.speed * dt;
              d.y += Math.sin(ang) * d.speed * dt;
              if (Math.hypot(d.x - 400, d.y - 225) < 28) {
                drones.splice(i, 1);
                hp -= 1;
                syncHud();
                if (hp <= 0) endGame('แกนพลังงานถูกทำลาย!', 'สกัดโดรนได้รวม ' + score + ' คะแนน');
                continue;
              }
              for (let j = bullets.length - 1; j >= 0; j--) {
                if (Math.hypot(d.x - bullets[j].x, d.y - bullets[j].y) < 18) {
                  drones.splice(i, 1);
                  bullets.splice(j, 1);
                  score += 50;
                  if (score >= level * 350) level += 1;
                  syncHud();
                  break;
                }
              }
            }
          } else if (MODE === 'kitchen') {
            orderSpawnAcc += dt;
            if (orderSpawnAcc > Math.max(2.2, 4.2 - level * 0.3) && orders.length < 4) {
              orderSpawnAcc = 0;
              orders.push({ dish: Math.floor(Math.random() * 4), patience: Math.max(6, 13 - level), maxPatience: Math.max(6, 13 - level) });
            }
            for (let i = orders.length - 1; i >= 0; i--) {
              orders[i].patience -= dt;
              if (orders[i].patience <= 0) {
                orders.splice(i, 1);
                hp -= 1;
                syncHud();
                if (hp <= 0) endGame('ลูกค้าหมดความอดทน!', 'คะแนนบริการรวม ' + score);
              }
            }
          }
        }

        // ---------------- RENDER ----------------
        ctx.fillStyle = '#111318';
        ctx.fillRect(0, 0, 800, 450);

        // Subtle grid
        ctx.strokeStyle = '#1c212b';
        ctx.lineWidth = 1;
        for (let x = 0; x <= 800; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 450); ctx.stroke(); }
        for (let y = 0; y <= 450; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(800, y); ctx.stroke(); }

        if (MODE === 'dodge') {
          for (const o of orbs) {
            ctx.fillStyle = ACCENT;
            ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
          }
          for (const h of hazards) {
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = player.dashTimer > 0 ? '#ffffff' : THEME;
          ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2); ctx.fill();
        } else if (MODE === 'constellation') {
          const cellSize = 300 / gridSize;
          const startX = 400 - 150;
          const startY = 225 - 150;
          for (let r = 0; r < gridSize; r++) {
            for (let c = 0; c < gridSize; c++) {
              const x = startX + c * cellSize;
              const y = startY + r * cellSize;
              ctx.fillStyle = grid[r][c] ? THEME : '#20242c';
              ctx.strokeStyle = grid[r][c] ? ACCENT : '#363e4f';
              ctx.lineWidth = 2;
              ctx.fillRect(x + 6, y + 6, cellSize - 12, cellSize - 12);
              ctx.strokeRect(x + 6, y + 6, cellSize - 12, cellSize - 12);
              ctx.fillStyle = grid[r][c] ? '#111318' : '#7b8498';
              ctx.font = 'bold 20px sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText(grid[r][c] ? '★' : '☆', x + cellSize / 2, y + cellSize / 2 + 7);
            }
          }
        } else if (MODE === 'turret') {
          ctx.fillStyle = '#20242c';
          ctx.strokeStyle = THEME;
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(400, 225, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          const ang = Math.atan2(aim.y - 225, aim.x - 400);
          ctx.strokeStyle = ACCENT; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(400, 225); ctx.lineTo(400 + Math.cos(ang) * 36, 225 + Math.sin(ang) * 36); ctx.stroke();
          ctx.fillStyle = ACCENT;
          for (const b of bullets) { ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.fill(); }
          ctx.fillStyle = '#f43f5e';
          for (const d of drones) { ctx.beginPath(); ctx.arc(d.x, d.y, 12, 0, Math.PI * 2); ctx.fill(); }
        } else if (MODE === 'tactics') {
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 8; c++) {
              const x = 80 + c * 80, y = 65 + r * 80;
              const dist = Math.abs(r - heroPos.r) + Math.abs(c - heroPos.c);
              ctx.fillStyle = dist <= 2 ? '#1e2b3d' : '#181c24';
              ctx.strokeStyle = '#333b4d';
              ctx.fillRect(x + 2, y + 2, 76, 76);
              ctx.strokeRect(x + 2, y + 2, 76, 76);
            }
          }
          ctx.fillStyle = THEME;
          ctx.beginPath(); ctx.arc(80 + heroPos.c * 80 + 40, 65 + heroPos.r * 80 + 40, 22, 0, Math.PI * 2); ctx.fill();
          for (const en of enemies) {
            ctx.fillStyle = '#f43f5e';
            ctx.fillRect(80 + en.c * 80 + 18, 65 + en.r * 80 + 18, 44, 44);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 14px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('HP ' + en.hp, 80 + en.c * 80 + 40, 65 + en.r * 80 + 45);
          }
        } else if (MODE === 'kitchen') {
          ctx.fillStyle = '#a5aebc';
          ctx.font = 'bold 16px sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText('คิวออเดอร์ลูกค้า (เสิร์ฟใบซ้ายสุดก่อน):', 36, 48);
          orders.forEach((ord, idx) => {
            const x = 36 + idx * 185;
            ctx.fillStyle = '#20242c';
            ctx.strokeStyle = idx === 0 ? THEME : '#343c4d';
            ctx.lineWidth = idx === 0 ? 3 : 1;
            ctx.fillRect(x, 76, 170, 220);
            ctx.strokeRect(x, 76, 170, 220);
            ctx.fillStyle = DISH_COLORS[ord.dish];
            ctx.beginPath(); ctx.arc(x + 85, 145, 34, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#f5f6f8';
            ctx.font = 'bold 15px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText((ord.dish + 1) + '. ' + DISH_NAMES[ord.dish], x + 85, 215);
            const pct = Math.max(0, ord.patience / ord.maxPatience);
            ctx.fillStyle = '#111318';
            ctx.fillRect(x + 16, 250, 138, 16);
            ctx.fillStyle = pct > 0.35 ? '#22c55e' : '#f43f5e';
            ctx.fillRect(x + 16, 250, 138 * pct, 16);
          });
        }

        requestAnimationFrame(tick);
      }

      resetAll();
      requestAnimationFrame(tick);
    })();
  </script>
</body>
</html>`;
}
