(() => {
  'use strict';
  const R = window.__rubble;
  if (!R || typeof Peer === 'undefined') return;

  const PREFIX = 'rubble-front-room-';
  let peer = null;
  let conn = null;
  let isHost = false;
  let syncTimer = null;
  let localHero = null;
  let remoteHero = null;
  let myRoleIdx = 0;

  // Theo dõi nhân vật người chơi bấm chọn ngoài menu (phím 1, 2, 3 hoặc click thẻ)
  function bindRoleTracker() {
    const cards = document.querySelectorAll('#roles button');
    cards.forEach((btn, idx) => {
      btn.addEventListener('click', () => { myRoleIdx = idx; });
    });
    window.addEventListener('keydown', e => {
      const menu = document.getElementById('menu');
      if (menu && !menu.hidden && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
        myRoleIdx = Number(e.code.slice(-1)) - 1;
      }
    });
  }
  bindRoleTracker();

  // 1. Giao diện chọn Chế độ, chọn Đội & Tạo/Vào phòng ở góc trên bên trái
  const box = document.createElement('div');
  box.style.cssText = `
    position: fixed; top: 10px; left: 10px; z-index: 9999;
    background: rgba(20, 17, 15, 0.94); border: 1px solid #e0793a;
    color: #fff; font-family: monospace; font-size: 12px;
    padding: 8px 10px; border-radius: 6px; display: flex;
    flex-direction: column; gap: 6px; box-shadow: 0 4px 12px rgba(0,0,0,0.55);
  `;
  box.innerHTML = `
    <div style="font-weight:bold;color:#ffe3a8;">CHƠI ONLINE (P2P)</div>
    <div style="display:flex;gap:5px;align-items:center;">
      <select id="rf-mode" style="background:#241d19;color:#fff;border:1px solid #5a5048;border-radius:3px;padding:3px;">
        <option value="1v1">1v1 Đối đầu</option>
        <option value="3v3">3v3 (kèm Bot)</option>
        <option value="raid">Co-op Thủ thành</option>
      </select>
      <select id="rf-team" style="background:#241d19;color:#fff;border:1px solid #5a5048;border-radius:3px;padding:3px;">
        <option value="0">Đội Xanh (Dưới)</option>
        <option value="1">Đội Đỏ (Trên)</option>
      </select>
    </div>
    <div style="display:flex;gap:5px;">
      <button id="rf-host" style="cursor:pointer;background:#e0793a;color:#fff;border:none;padding:4px 8px;border-radius:3px;font-weight:bold;">Tạo phòng</button>
      <input id="rf-code" placeholder="Mã 4 số" maxlength="4" style="width:66px;padding:3px 5px;background:#241d19;color:#fff;border:1px solid #5a5048;border-radius:3px;text-align:center;">
      <button id="rf-join" style="cursor:pointer;background:#58b7e8;color:#111;border:none;padding:4px 8px;border-radius:3px;font-weight:bold;">Vào</button>
    </div>
    <div id="rf-status" style="color:#a8998a;font-size:11px;">Chọn tướng dưới menu rồi Tạo/Vào phòng</div>
  `;
  document.body.appendChild(box);

  const selMode = document.getElementById('rf-mode');
  const selTeam = document.getElementById('rf-team');
  const btnHost = document.getElementById('rf-host');
  const btnJoin = document.getElementById('rf-join');
  const inpCode = document.getElementById('rf-code');
  const lblStatus = document.getElementById('rf-status');

  inpCode.addEventListener('keydown', e => e.stopPropagation());

  // Nếu chọn Co-op Thủ thành thì khóa về Đội Xanh
  selMode.onchange = () => {
    if (selMode.value === 'raid') {
      selTeam.value = '0';
      selTeam.disabled = true;
    } else {
      selTeam.disabled = false;
    }
  };

  function setStatus(txt, color = '#a8998a') {
    lblStatus.textContent = txt;
    lblStatus.style.color = color;
  }

  // 2. Host: Tạo phòng
  btnHost.onclick = () => {
    if (peer) peer.destroy();
    isHost = true;
    const shortCode = String(Math.floor(1000 + Math.random() * 9000));
    setStatus('Đang tạo phòng...', '#ffd23b');

    peer = new Peer(PREFIX + shortCode);
    peer.on('open', () => {
      inpCode.value = shortCode;
      setStatus(`Mã phòng: ${shortCode} | Chờ người chơi 2...`, '#7ddc6a');
    });

    peer.on('connection', connection => {
      conn = connection;
      setupConnection();
    });

    peer.on('error', err => setStatus('Lỗi: ' + err.type, '#ff6b8b'));
  };

  // 3. Guest: Nhập mã để vào phòng
  btnJoin.onclick = () => {
    const code = inpCode.value.trim();
    if (code.length < 4) {
      setStatus('Hãy nhập đủ 4 số mã phòng!', '#ff6b8b');
      return;
    }
    if (peer) peer.destroy();
    isHost = false;
    setStatus('Đang kết nối tới phòng ' + code + '...', '#ffd23b');

    peer = new Peer();
    peer.on('open', () => {
      conn = peer.connect(PREFIX + code, { reliable: true });
      setupConnection();
    });
    peer.on('error', err => setStatus('Không tìm thấy phòng (' + err.type + ')', '#ff6b8b'));
  };

  // 4. Bắt tay đồng bộ Chế độ, Đội và Tướng của 2 người chơi
  function setupConnection() {
    conn.on('open', () => {
      if (!isHost) {
        setStatus('Đã vào phòng! Đang đồng bộ đội...', '#7ddc6a');
        conn.send({
          type: 'hello',
          team: Number(selTeam.value),
          roleIdx: myRoleIdx
        });
      }
    });

    conn.on('data', data => {
      if (!data || !data.type) return;

      // Host nhận lựa chọn của Guest và chốt cấu hình trận đấu
      if (data.type === 'hello' && isHost) {
        const mode = selMode.value;
        const hostTeam = mode === 'raid' ? 0 : Number(selTeam.value);
        let guestTeam = mode === 'raid' ? 0 : Number(data.team);

        // Nếu đấu 1v1 mà 2 người chọn trùng đội, tự động xếp Guest sang đội đối thủ
        if (mode === '1v1' && guestTeam === hostTeam) {
          guestTeam = 1 - hostTeam;
        }

        const cfg = {
          mode,
          seed: Math.floor(Math.random() * 999999),
          hostTeam,
          guestTeam,
          hostRoleIdx: myRoleIdx,
          guestRoleIdx: Number(data.roleIdx) || 0
        };

        startOnlineMatch(cfg, true);
        conn.send({ type: 'start', cfg });
        return;
      }

      // Guest nhận cấu hình trận đấu từ Host
      if (data.type === 'start' && !isHost) {
        startOnlineMatch(data.cfg, false);
        return;
      }

      const G = R.G;
      if (!G || G.state !== 'play' || !remoteHero) return;

      if (data.type === 'sync') {
        remoteHero.x = data.x;
        remoteHero.y = data.y;
        remoteHero.aim = data.aim;
        remoteHero.hp = data.hp;
        remoteHero.dead = data.dead;
        remoteHero.weapon = data.weapon;
      }

      if (data.type === 'hq' && !isHost) {
        G.hqs.ally.hp = data.ally;
        G.hqs.foe.hp = data.foe;
      }

      if (data.type === 'act') {
        remoteHero.x = data.x;
        remoteHero.y = data.y;
        remoteHero.aim = data.aim;
        if (data.act === 'attack') R.attack(remoteHero);
        else if (data.act === 'dash') R.dash(remoteHero);
        else if (data.act === 'wall') R.placeWall(remoteHero);
      }
    });

    conn.on('close', () => {
      setStatus('Người chơi kia đã thoát phòng', '#ff6b8b');
      if (syncTimer) clearInterval(syncTimer);
    });
  }

  function applyRole(hero, roleIdx) {
    const r = R.ROLES[roleIdx] || R.ROLES[0];
    hero.role = r;
    hero.element = r.element;
    hero.max = r.hp;
    hero.hp = r.hp;
  }

  // 5. Khởi tạo trận đấu theo đúng Chế độ và Đội đã chọn
  function startOnlineMatch(cfg, amHost) {
    const myIdx = amHost ? cfg.hostRoleIdx : cfg.guestRoleIdx;
    if (R.pick) R.pick(myIdx);
    R.start(cfg.mode, cfg.seed);

    const G = R.G;
    let hostHero = null;
    let guestHero = null;

    if (cfg.mode === 'raid') {
      // Cả 2 cùng Đội Xanh (team = 0) thủ thành chống đợt quái
      hostHero = G.heroes[0];
      if (G.heroes.length < 2 && R.makeHero && R.place) {
        const h2 = R.makeHero(1, 0, R.ROLES[cfg.guestRoleIdx], false, 'player');
        R.place(h2);
        G.heroes.push(h2);
      }
      guestHero = G.heroes[1] || G.heroes[0];
    } else if (cfg.mode === '1v1') {
      hostHero = G.heroes.find(h => h.team === cfg.hostTeam);
      guestHero = G.heroes.find(h => h.team === cfg.guestTeam);
    } else if (cfg.mode === '3v3') {
      if (cfg.hostTeam !== cfg.guestTeam) {
        // 2 người ở 2 đội khác nhau, mỗi bên có thêm 2 Bot
        hostHero = G.heroes.find(h => h.team === cfg.hostTeam);
        guestHero = G.heroes.find(h => h.team === cfg.guestTeam);
      } else {
        // 2 người chọn cùng 1 đội trong 3v3 (2 người + 1 Bot vs 3 Bot)
        const sameTeamHeroes = G.heroes.filter(h => h.team === cfg.hostTeam);
        hostHero = sameTeamHeroes[0];
        guestHero = sameTeamHeroes[1];
      }
    }

    applyRole(hostHero, cfg.hostRoleIdx);
    applyRole(guestHero, cfg.guestRoleIdx);
    hostHero.bot = false;
    guestHero.bot = false;

    localHero = amHost ? hostHero : guestHero;
    remoteHero = amHost ? guestHero : hostHero;
    G.p = localHero;

    if (R.updateSight) R.updateSight();

    const teamName = localHero.team === 0 ? 'ĐỘI XANH' : 'ĐỘI ĐỎ';
    const relation = localHero.team === remoteHero.team ? 'CÙNG ĐỘI' : 'ĐỐI ĐẦU';
    setStatus(`${cfg.mode.toUpperCase()} | Bạn: ${teamName} (${relation})`, '#7ddc6a');
    G.msg = `ONLINE ${cfg.mode.toUpperCase()} - ${teamName}!`;
    G.msgT = 2.5;

    hookLocalActions();

    if (syncTimer) clearInterval(syncTimer);
    let tick = 0;
    syncTimer = setInterval(() => {
      if (!conn || !conn.open || !R.G || R.G.state !== 'play' || !localHero) return;
      conn.send({
        type: 'sync',
        x: localHero.x,
        y: localHero.y,
        aim: localHero.aim,
        hp: localHero.hp,
        dead: localHero.dead,
        weapon: localHero.weapon
      });
      if (isHost && ++tick % 10 === 0) {
        conn.send({ type: 'hq', ally: R.G.hqs.ally.hp, foe: R.G.hqs.foe.hp });
      }
    }, 40);
  }

  let hooked = false;
  function hookLocalActions() {
    if (hooked) return;
    hooked = true;

    const origAttack = R.attack;
    R.attack = function (h = R.G.p, ...args) {
      if (conn && conn.open && h === localHero) {
        conn.send({ type: 'act', act: 'attack', x: h.x, y: h.y, aim: h.aim });
      }
      return origAttack.call(this, h, ...args);
    };

    const origDash = R.dash;
    R.dash = function (h = R.G.p, ...args) {
      if (conn && conn.open && h === localHero) {
        conn.send({ type: 'act', act: 'dash', x: h.x, y: h.y, aim: h.aim });
      }
      return origDash.call(this, h, ...args);
    };

    const origWall = R.placeWall;
    R.placeWall = function (h = R.G.p, ...args) {
      if (conn && conn.open && h === localHero) {
        conn.send({ type: 'act', act: 'wall', x: h.x, y: h.y, aim: h.aim });
      }
      return origWall.call(this, h, ...args);
    };
  }
})();