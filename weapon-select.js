(() => {
  'use strict';

  const R = window.__rubble;
  if (!R || !Array.isArray(R.WEAPONS)) return;

  const STORAGE_KEY = 'rf_start_weapon_idx';
  const BOT_WPN_KEY = 'rf_bot_start_weapon';

  // Thông tin bổ sung hiển thị trên từng thẻ vũ khí
  const WEAPON_META = [
    { tag: 'MELEE',  info: '100% DMG • FAST SWEEP' },
    { tag: 'MELEE',  info: '100% DMG • 3RD SHOCKWAVE' },
    { tag: 'MELEE',  info: '2X HIT • POUNCE LEAP' },
    { tag: 'MELEE',  info: '180% DMG • HEAVY 160°' },
    { tag: 'MELEE',  info: '120% DMG • 180° PULL' },
    { tag: 'MELEE',  info: '120% DMG • LONG THRUST' },
    { tag: 'MELEE',  info: 'COMBO • THRUST & SWEEP' },
    { tag: 'RANGED', info: '45% DMG • RAPID FIRE' },
    { tag: 'RANGED', info: '198% DMG • HEAVY BOLT' },
    { tag: 'RANGED', info: '108% DMG • ELEMENT ORB' }
  ];

  // Vẽ icon pixel-art 16x16 cho Tay không & 10 loại vũ khí
  const PAL = {
    o: '#17110e', s: '#dfe6ee', d: '#7b8594', w: '#ffffff',
    g: '#f2c53d', b: '#9a643a', r: '#e8584a', c: '#58b7e8',
    p: '#b97aff', f: '#ff8a2a', skin: '#e8b48a'
  };

  function makeIcon(rows) {
    const cv = document.createElement('canvas');
    cv.width = 16;
    cv.height = 16;
    const g = cv.getContext('2d');
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (PAL[ch]) {
          g.fillStyle = PAL[ch];
          g.fillRect(x, y, 1, 1);
        }
      });
    });
    return cv;
  }

  const FIST_ICON = [
    '................',
    '....oooooooo....',
    '...oSSSSSSSSo...'.replace(/S/g, 'skin'),
    '..oSSSSSSSSSSo..'.replace(/S/g, 'skin'),
    '..oSSoSSoSSoSo..'.replace(/S/g, 'skin'),
    '..oSSSSSSSSSSo..'.replace(/S/g, 'skin'),
    '...oSSSSSSSSo...'.replace(/S/g, 'skin'),
    '....oooooooo....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ];

  // Helper vẽ nhanh các pixel icon gọn sạch
  function sprite16(grid, map) {
    const cv = document.createElement('canvas');
    cv.width = 16;
    cv.height = 16;
    const g = cv.getContext('2d');
    grid.forEach((r, y) => {
      for (let x = 0; x < r.length; x++) {
        const col = map[r[x]];
        if (col) {
          g.fillStyle = col;
          g.fillRect(x, y, 1, 1);
        }
      }
    });
    return cv;
  }

  const ICONS = {
    '-1': sprite16([
      '................',
      '....oooooo......',
      '...osssssso.....',
      '..osssssssso....',
      '..ossossosso....',
      '..osssssssso....',
      '...osssssso.....',
      '....oooooo......',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], { o: '#17110e', s: '#e8b48a' }),
    0: sprite16([ // SHORT SWORD
      '............oo..',
      '...........owwo.',
      '..........owwso.',
      '.........owwso..',
      '........owwso...',
      '.......owwso....',
      '....ooowwso.....',
      '...ogggwso......',
      '....ooggo.......',
      '...obbooo.......',
      '..obbo..........',
      '.oggo...........',
      '.ooo............',
      '................',
      '................',
      '................'
    ], PAL),
    1: sprite16([ // GAUNTLETS
      '................',
      '...oooooooooo...',
      '..osssssssssso..',
      '.oswwsssssswwso.',
      '.osddssssssddso.',
      '.osssssssssssso.',
      '..oggggggggggo..',
      '..orrrrrrrrrro..',
      '...oooooooooo...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], PAL),
    2: sprite16([ // CLAWS
      '................',
      '..oo...oo...oo..',
      '.owwo.owwo.owwo.',
      '.osso.osso.osso.',
      '.oddo.oddo.oddo.',
      '..oooooooooooo..',
      '..orrrrrrrrrro..',
      '..oddddddddddo..',
      '...oooooooooo...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], PAL),
    3: sprite16([ // GREATSWORD
      '.............ooo',
      '............owwo',
      '...........owwso',
      '..........owwsdo',
      '.........owwsdo.',
      '........owwsdo..',
      '.......owwsdo...',
      '......owwsdo....',
      '...ooowwsdo.....',
      '..ogggggdo......',
      '...oogggo.......',
      '..obbbooo.......',
      '.obbbo..........',
      'ogggo...........',
      'oooo............',
      '................'
    ], PAL),
    4: sprite16([ // SCYTHE
      '....ooooooooo...',
      '..oowwwwwwwwso..',
      '.owwssssssssddo.',
      'owwsddddddddddo.',
      'owdo......obbo..',
      'ooo......obbo...',
      '........obbo....',
      '.......obbo.....',
      '......obbo......',
      '.....obbo.......',
      '....obbo........',
      '...obbo.........',
      '..obbo..........',
      '.obbo...........',
      '.ooo............',
      '................'
    ], PAL),
    5: sprite16([ // SPEAR
      '.............oo.',
      '............owwo',
      '...........owwso',
      '..........owwsdo',
      '.........ogggoo.',
      '........obbo....',
      '.......obbo.....',
      '......obbo......',
      '.....obbo.......',
      '....obbo........',
      '...obbo.........',
      '..obbo..........',
      '.obbo...........',
      'obbo............',
      'ooo.............',
      '................'
    ], PAL),
    6: sprite16([ // STAFF
      '...........oooo.',
      '..........occcco',
      '.........ocwwwwc',
      '.........ocwwwwc',
      '..........occcco',
      '.........oggggo.',
      '........obbo....',
      '.......obbo.....',
      '......obbo......',
      '.....obbo.......',
      '....obbo........',
      '...obbo.........',
      '..obbo..........',
      '.obbo...........',
      'ooo.............',
      '................'
    ], PAL),
    7: sprite16([ // PISTOL
      '................',
      '................',
      '................',
      '...oooooooooo...',
      '..oddddddddddo..',
      '..osssssssssso..',
      '..oddddddddddo..',
      '...oooobbbboo...',
      '......obbbbo....',
      '.....obbbbo.....',
      '.....obbbbo.....',
      '......oooo......',
      '................',
      '................',
      '................',
      '................'
    ], PAL),
    8: sprite16([ // CROSSBOW
      '......oooo......',
      '.....occcco.....',
      '....oc....co....',
      '...oc..oo..co...',
      '..oc.owwwwo.co..',
      '.oc..obbbbo..co.',
      'oc...obbbbo...co',
      '.ooooobbbbooooo.',
      '.....obbbbo.....',
      '.....obbbbo.....',
      '......oooo......',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], PAL),
    9: sprite16([ // MAGIC TOME
      '................',
      '...oooooooooo...',
      '..oppppppppppo..',
      '.opwwwwwwwwwppo.',
      '.opwgggggggwppo.',
      '.opwgfffffgwppo.',
      '.opwgggggggwppo.',
      '.opwwwwwwwwwppo.',
      '..oppppppppppo..',
      '...oooooooooo...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................'
    ], PAL)
  };

  // Trạng thái lựa chọn của người chơi
  let selectedWeapon = Number(localStorage.getItem(STORAGE_KEY));
  if (!Number.isInteger(selectedWeapon) || selectedWeapon < -1 || selectedWeapon >= R.WEAPONS.length) {
    selectedWeapon = 0; // Mặc định chọn Short Sword
  }

  let botsGetWeapons = localStorage.getItem(BOT_WPN_KEY) !== '0';

  // Chèn CSS giao diện khung chọn vũ khí vào trang
  const style = document.createElement('style');
  style.textContent = `
    #weapon-box {
      width: min(880px, 94%);
      margin: 6px auto 10px;
      padding: 8px 10px;
      background: rgba(14, 11, 9, 0.78);
      border: 1px solid #4a3d33;
      border-radius: 6px;
      text-align: left;
    }
    #weapon-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
      font-size: 12px;
      letter-spacing: 0.5px;
      color: #ffe3a8;
      font-weight: bold;
    }
    #weapon-head label {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 11px;
      font-weight: normal;
      color: #c8bfb2;
      cursor: pointer;
      user-select: none;
    }
    #weapon-grid {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 6px;
    }
    .wpn-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      padding: 6px 4px;
      background: #1e1814;
      border: 1px solid #3f342c;
      border-radius: 4px;
      color: #d8cfc0;
      cursor: pointer;
      transition: transform 0.08s ease, border-color 0.1s ease, background 0.1s ease;
    }
    .wpn-card:hover {
      border-color: #9e8873;
      background: #28201b;
    }
    .wpn-card[aria-checked="true"] {
      border-color: #ffe3a8;
      background: #33271e;
      box-shadow: 0 0 0 1px #ffe3a8 inset;
      transform: translateY(-1px);
    }
    .wpn-card canvas {
      width: 24px;
      height: 24px;
      image-rendering: pixelated;
    }
    .wpn-name {
      font-size: 10px;
      font-weight: bold;
      color: #fff;
      text-align: center;
      line-height: 1.15;
    }
    .wpn-tag {
      font-size: 9px;
      padding: 1px 4px;
      border-radius: 3px;
      font-weight: bold;
    }
    .wpn-tag.melee { background: rgba(125, 220, 106, 0.16); color: #7ddc6a; }
    .wpn-tag.ranged { background: rgba(88, 183, 232, 0.18); color: #58b7e8; }
    .wpn-tag.fist { background: rgba(216, 207, 192, 0.14); color: #c8bfb2; }
    .wpn-info {
      font-size: 8.5px;
      color: #a8998a;
      text-align: center;
      line-height: 1.1;
    }
  `;
  document.head.appendChild(style);

  // Dựng giao diện chọn vũ khí trong #menu
  const menu = document.getElementById('menu');
  const rolesEl = document.getElementById('roles');
  const cardButtons = new Map();

  function selectWeapon(idx) {
    selectedWeapon = idx;
    localStorage.setItem(STORAGE_KEY, String(idx));
    cardButtons.forEach((btn, key) => {
      btn.setAttribute('aria-checked', String(key === idx));
    });
  }

  if (menu && rolesEl) {
    const box = document.createElement('div');
    box.id = 'weapon-box';

    const head = document.createElement('div');
    head.id = 'weapon-head';
    head.innerHTML = `
      <span>CHOOSE STARTING WEAPON (Q / E TO CYCLE)</span>
      <label><input type="checkbox" id="botStartWpnChk" ${botsGetWeapons ? 'checked' : ''}> Give AI bots random starting weapons</label>
    `;
    box.appendChild(head);

    const grid = document.createElement('div');
    grid.id = 'weapon-grid';
    grid.setAttribute('role', 'radiogroup');
    grid.setAttribute('aria-label', 'Choose starting weapon');

    const entries = [
      { idx: -1, name: 'BARE HANDS', tag: 'FIST', cls: 'fist', info: '50% DMG • INFINITE' },
      ...R.WEAPONS.map((w, idx) => ({
        idx,
        name: w.name,
        tag: WEAPON_META[idx]?.tag || (w.shot ? 'RANGED' : 'MELEE'),
        cls: w.shot ? 'ranged' : 'melee',
        info: WEAPON_META[idx]?.info || ''
      }))
    ];

    for (const item of entries) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wpn-card';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(item.idx === selectedWeapon));

      const icon = ICONS[item.idx];
      if (icon) btn.appendChild(icon);

      const nameEl = document.createElement('div');
      nameEl.className = 'wpn-name';
      nameEl.textContent = item.name;

      const tagEl = document.createElement('div');
      tagEl.className = 'wpn-tag ' + item.cls;
      tagEl.textContent = item.tag;

      const infoEl = document.createElement('div');
      infoEl.className = 'wpn-info';
      infoEl.textContent = item.info;

      btn.append(nameEl, tagEl, infoEl);
      btn.addEventListener('click', () => selectWeapon(item.idx));

      cardButtons.set(item.idx, btn);
      grid.appendChild(btn);
    }

    box.appendChild(grid);
    rolesEl.insertAdjacentElement('afterend', box);

    const chk = document.getElementById('botStartWpnChk');
    if (chk) {
      chk.addEventListener('change', () => {
        botsGetWeapons = chk.checked;
        localStorage.setItem(BOT_WPN_KEY, botsGetWeapons ? '1' : '0');
      });
    }
  }

  // Cho phép nhấn Q / E hoặc Mũi tên Trái / Phải ở màn hình Menu để đổi vũ khí nhanh
  window.addEventListener('keydown', (e) => {
    if (!menu || menu.hidden) return;
    const order = [-1, ...R.WEAPONS.map((_, i) => i)];
    const pos = order.indexOf(selectedWeapon);
    if (e.code === 'KeyQ' || e.code === 'ArrowLeft') {
      const next = order[(pos + order.length - 1) % order.length];
      selectWeapon(next);
    } else if (e.code === 'KeyE' || e.code === 'ArrowRight') {
      const next = order[(pos + 1) % order.length];
      selectWeapon(next);
    }
  });

  // Hàm gán vũ khí cho nhân vật (tương thích cả hệ thống độ bền 100/50 nếu có)
  function equipWeaponToHero(h, wpnIdx) {
    if (!h) return;
    h.weapon = wpnIdx;
    h.combo = 0;
    h.gaunt = 0;
    if (wpnIdx >= 0 && R.WEAPONS[wpnIdx]) {
      const maxUses = R.WEAPONS[wpnIdx].shot ? 50 : 100;
      if ('uses' in h) h.uses = maxUses;
      if ('maxUses' in h) h.maxUses = maxUses;
      if ('dur' in h) h.dur = maxUses;
      if ('maxDur' in h) h.maxDur = maxUses;
      if ('wpnUses' in h) h.wpnUses = maxUses;
      if ('ammo' in h) h.ammo = maxUses;
    }
  }

  // Áp dụng vũ khí khởi đầu ngay khi bắt đầu mỗi trận đấu mới
  let lastG = null;
  function applyStartingWeapons(G) {
    if (!G || !Array.isArray(G.heroes) || !G.p) return;
    equipWeaponToHero(G.p, selectedWeapon);

    if (botsGetWeapons) {
      for (const h of G.heroes) {
        if (h === G.p || !h.bot) continue;
        if (h.weapon < 0) {
          const rndWpn = Math.floor(Math.random() * R.WEAPONS.length);
          equipWeaponToHero(h, rndWpn);
        }
      }
    }

    if (selectedWeapon >= 0 && R.WEAPONS[selectedWeapon] && G.state === 'play') {
      G.msg = 'EQUIPPED: ' + R.WEAPONS[selectedWeapon].name;
      G.msgT = 2.2;
    }
  }

  function watchMatchStart() {
    const G = R.G;
    if (G && G !== lastG) {
      lastG = G;
      applyStartingWeapons(G);
    }
    requestAnimationFrame(watchMatchStart);
  }
  requestAnimationFrame(watchMatchStart);
})();