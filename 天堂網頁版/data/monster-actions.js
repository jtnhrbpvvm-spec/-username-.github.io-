const MonsterActions = (() => {
  const directions = {NW: 0, N: 1, NE: 2, E: 3, SE: 4, S: 5, SW: 6, W: 7};
  const loaded = new Map();
  // Lucifer's giant atlases are used only by its compact canvas layers. Keep
  // a small working set instead of pinning all 24 decoded sheets.
  const luciferAtlas = file => /^(?:wuhun-more-16734-|wuhun-body-more-(?:8-16951|128-16952)-|wuhun-blend-more-(?:8-16967|128-16968|8-16969|128-16970)-)/.test(file);
  const luciferCacheLimit = 12, compactPainted = new WeakMap(), luciferRecentlyUsed = new Map();
  function touchLucifer(file,image) {
    if (!luciferAtlas(file)) return;
    luciferRecentlyUsed.delete(file); luciferRecentlyUsed.set(file,image);
    if(luciferRecentlyUsed.size<=luciferCacheLimit)return;
    for(const [key,img] of luciferRecentlyUsed){
      if(luciferRecentlyUsed.size<=luciferCacheLimit)break;
      if(key!==file&&img.complete){loaded.delete(key);luciferRecentlyUsed.delete(key);}
    }
  }
  const walkVectors = {NW: [-24,-12], N: [0,-24], NE: [24,-12], E: [48,0], SE: [24,12], S: [0,24], SW: [-24,12], W: [-48,0]};
  const walkCorrections = new WeakMap();
  function walkOffset(frames, heading, index, legacy = false) {
    if (frames.length < 3) return [0, 0];
    let headings = walkCorrections.get(frames);
    if (!headings) { headings = new Map(); walkCorrections.set(frames, headings); }
    if (!headings.has(heading)) {
      const [vx, vy] = walkVectors[heading] || [0, 0];
      const length = vx * vx + vy * vy;
      let weighted = 0, sumSquares = 0;
      // Fit the baked-in forward translation across the whole clip. Subtract only
      // that component, preserving the original stride and vertical animation.
      for (const [i, frame] of frames.entries()) {
        const [, , w, h, x, y] = legacy ? frame : [null, null, frame[3], frame[4], frame[1], frame[2]];
        const t = (i - (frames.length - 1) / 2) / frames.length;
        weighted += t * ((x + w / 2) * vx + (y + h) * vy);
        sumSquares += t * t;
      }
      const fit = length && weighted / (sumSquares * length);
      headings.set(heading, fit >= .3 ? [vx * Math.min(1.35, fit), vy * Math.min(1.35, fit)] : [0, 0]);
    }
    const [x, y] = headings.get(heading);
    return [x * index / frames.length, y * index / frames.length];
  }
  const asset = file => 'assets/monster-actions/' + (file==='dk-original-11655-0.webp'?'dk-11655-flame-alpha.png':file) + (file.startsWith('extra-poly-')?'?v=complete-layers5':'');
  const get = (gfx, heading, clip, weapon) => {
    const key = 'd' + (directions[heading] ?? 5) + '/' + clip;
    const variant = weaponMorphModes[gfx]?.[weapon];
    if(weapon===20&&clip==='attack')return weaponMorphFrames[variant]?.[key];
    return weaponMorphFrames[variant]?.[key] || (typeof dollWalkActions!=='undefined'&&dollWalkActions[gfx]?.[key]) || monsterActionIndex[gfx]?.[key];
  };
  const groundAnchors = new WeakMap();
  function groundAnchor(gfx, heading, weapon) {
    const bodyAnchor=window.NativeMorphGroundAnchors?.[gfx]?.[heading];
    if(bodyAnchor)return bodyAnchor;
    // Use the resting body, not the current attack frame or its extended weapon.
    const frames = get(gfx, heading, 'idle') || get(gfx, heading, 'idle', weapon);
    if (!frames?.length) return [0, 0];
    if (!groundAnchors.has(frames)) {
      const xs = frames.map(f => f[1] + f[3] / 2).sort((a,b) => a-b);
      const ys = frames.map(f => f[2] + f[4]).sort((a,b) => a-b);
      const mid = Math.floor(frames.length / 2);
      groundAnchors.set(frames, [xs[mid], ys[mid]]);
    }
    return groundAnchors.get(frames);
  }
  const weaponBases = {sword:4, blunt:11, tohandblunt:11, bow:20, singlebow:20, spear:24, singlespear:24, chainsword:24, staff:40, tohandstaff:40, parasol:40, dagger:46, tohandsword:50, edoryu:54, claw:58, kiringku:58, gauntlet:62};
  const equippedWeapon = () => {
    const type = window.OwnedInventory?.equippedWeaponType;
    const gfx = window.activeTransformCard?.p?.gfx;
    return type === 'chainsword' && weaponMorphModes[gfx]?.[83] ? 83 : weaponBases[type];
  };
  const warmed = new Set();
  function warmWeapon(gfx, heading, weapon) {
    if (!gfx) return;
    const key = gfx + '/' + (weapon || 0) + '/' + heading;
    if (warmed.has(key)) return;
    warmed.add(key);
    for (const clip of ['idle', 'attack', 'hurt']) for (const frame of get(gfx, heading, clip, weapon) || []) load(frame[0]);
    for (const dir of Object.keys(directions)) for (const frame of get(gfx, dir, 'walk', weapon) || []) load(frame[0]);
  }
  const duration = frames => frames?.reduce((total, frame) => total + frame[5], 0) || 0;
  // 下載失敗的圖不能永遠留著（會變成靜止圖滑步）：還要用到時隔 3、6、12…最多 60 秒再試一次
  const failures = new Map();
  function failed(file) {
    const tries = (failures.get(file)?.tries || 0) + 1;
    failures.set(file, {tries, retryAt: performance.now() + Math.min(60000, 3000 * 2 ** (tries - 1))});
  }
  function load(file) {
    if (failures.has(file) && performance.now() >= failures.get(file).retryAt) {
      failures.get(file).retryAt = Infinity;
      loaded.delete(file);
    }
    if (!loaded.has(file)) {
      const image = new Image();
      loaded.set(file, image);
      touchLucifer(file,image);
      image.onload = () => failures.delete(file);
      image.onerror = () => failed(file);
      if (file !== 'dk-original-11618-0.webp') {
        image.src = asset(file);
        return image;
      }
      // 原始雷光圖集以黑底作加色混合。先轉為透明像素，避免瀏覽器合成時露出黑邊。
      const source = new Image();
      source.onerror = () => failed(file);
      source.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = source.naturalWidth;
        canvas.height = source.naturalHeight;
        const context = canvas.getContext('2d', {willReadFrequently:true});
        context.drawImage(source,0,0);
        const frame = context.getImageData(0,0,canvas.width,canvas.height);
        const pixels = frame.data;
        for(let i=0;i<pixels.length;i+=4){
          const level=Math.max(pixels[i],pixels[i+1],pixels[i+2]);
          if(level<=28){pixels[i+3]=0;continue;}
          const alpha=(level-28)/227;
          pixels[i+3]*=alpha;
          for(let channel=0;channel<3;channel++)pixels[i+channel]=pixels[i+channel]*255/level;
        }
        context.putImageData(frame,0,0);
        canvas.toBlob(blob=>{if(blob)image.src=URL.createObjectURL(blob);},'image/png');
      };
      source.src=asset(file);
    }
    const image=loaded.get(file);
    touchLucifer(file,image);
    return image;
  }
  function pose(now) {
    const action = characterActionState;
    if (action && now >= action.started && now < action.until) {
      return {clip: action.action, time: now - action.started};
    }
    if (characterDead) return {clip: 'death', time: Infinity};
    if (now < characterWalkUntil) {
      const phase = Math.max(0, Math.min(.999, (now - characterWalkStarted) / Math.max(1, characterWalkDuration)));
      return {clip: 'walk', phase};
    }
    return {clip: 'idle', time: now};
  }
  function paintSprite(element, frame, x, y, scale) {
    const [file, , , w, h, , sx, sy, atlasWidth] = frame;
    const image = load(file);
    if (!image.complete || !image.naturalWidth) return false;
    const style = element.style;
    if(element.dataset?.compactAtlas==='1'){
      // Paint only the cropped native frame; do not create giant CSS background
      // layers or repaint the same sprite on every game render tick.
      const prev=compactPainted.get(element);
      if(!prev||prev.frame!==frame||prev.src!==image.src){
        if(element.width!==w)element.width=w;
        if(element.height!==h)element.height=h;
        const ctx=element.getContext('2d');if(!ctx)return false;
        ctx.clearRect(0,0,w,h);ctx.drawImage(image,sx||0,sy||0,w,h,0,0,w,h);
        compactPainted.set(element,{frame,src:image.src});
      }
      const set=(key,value)=>{if(style[key]!==value)style[key]=value;};
      set('width',w*scale+'px');set('height',h*scale+'px');
      set('left',x*scale+'px');set('top',y*scale+'px');
      if(element.hidden)element.hidden=false;
      return true;
    }
    style.backgroundImage = 'url("' + image.src + '")';
    style.backgroundPosition = (-(sx || 0) * scale) + 'px ' + (-(sy || 0) * scale) + 'px';
    style.backgroundSize = (atlasWidth || image.naturalWidth) * scale + 'px auto';
    style.width = w * scale + 'px';
    style.height = h * scale + 'px';
    style.left = x * scale + 'px';
    style.top = y * scale + 'px';
    element.hidden = false;
    return true;
  }
  // 使用者 2026-11-16「全部拿掉」：死亡騎士系列只畫本體與自身光效，天地劫附加的大型光暈（圖層 20000 號以上）略過
  const strippedAuraGfx = new Set([12229, 12230, 12231, 12232, 12681]);
  function paintComposite(layers, overlays, left, top, scale, gfx) {
    if (!overlays) return;
    layers.extras.hidden = false;
    const compact=gfx===22020&&layers.extras.dataset.compactAtlas==='1';
    let shadowPainted=false;
    let index = 0;
    for (const [attribute, frame] of overlays) {
      // 這兩張死亡騎士的乘色遮罩在網頁上會把本體外緣塗成黑色。
      if (gfx === 12230 && frame[0].startsWith('dk-original-11619-')) continue;
      if (gfx === 12232 && frame[0].startsWith('dk-original-11656-')) continue;
      if (strippedAuraGfx.has(gfx) && /^dk-original-2\d{4}-/.test(frame[0])) continue; // 天地劫附加光暈（20000 號以上圖層）不畫
      let layer = layers.shadow, groundOffset = 0;
      if (attribute !== 'shadow') {
        layer = layers.extras.children[index++];
        if (!layer) {
          layer = document.createElement(compact?'canvas':'div');
          if(compact)layer.dataset.compactAtlas='1';
          layer.className = 'transform-atlas';
          layers.extras.append(layer);
        }
        const groundRing = gfx === 12681 && /^dk-original-(20545|20547|20548)-/.test(frame[0]);
        const behind = groundRing || gfx === 12681 && frame[0].startsWith('dk-original-20415-');
        const wuhunBodyLayer = frame[0].startsWith('wuhun-body-');
        const wuhunMatte = wuhunBodyLayer && attribute === 128;
        layer.style.zIndex = gfx === 12681 ? (behind ? '0' : '2') : wuhunBodyLayer ? (wuhunMatte ? '0' : '2') : '';
        layer.style.opacity = groundRing ? '.55' : wuhunMatte ? '.25' : '';
        layer.style.transform = groundRing ? 'scaleY(.62)' : '';
        groundOffset = groundRing ? 12 : 0;
        layer.style.mixBlendMode = attribute === 8 ? 'screen' : attribute === 128 && !wuhunMatte ? 'multiply' : 'normal';
      }
      if(!compact)layer.hidden = true;
      const drawn=paintSprite(layer, frame, left + frame[1], top + frame[2] + groundOffset, scale);
      if(compact){if(!drawn)layer.hidden=true;if(attribute==='shadow')shadowPainted=drawn;}
    }
    if(compact&&!shadowPainted)layers.shadow.hidden=true;
    for (; index < layers.extras.children.length; index++) layers.extras.children[index].hidden = true;
  }
  function draw(element, gfx, heading, animation, scale, weapon, layers) {
    const frames = get(gfx, heading, animation.clip, weapon);
    if (!frames?.length) return false;
    const compact=element.dataset?.compactAtlas==='1';
    if(!compact)for (const frame of frames) load(frame[0]);
    const total = duration(frames);
    const time = animation.phase != null ? animation.phase * total
      : animation.clip === 'idle' ? animation.time % total : Math.min(animation.time, total);
    let index = 0, passed = frames[0][5];
    while (index < frames.length - 1 && time >= passed) passed += frames[++index][5];
    const frame = frames[index];
    const [file, x, y, , , , sx, sy] = frame;
    const [dx, dy] = animation.clip === 'walk' ? walkOffset(frames, heading, index) : [0, 0];
    const left = x - dx, top = y - dy;
    if (!paintSprite(element, frame, left, top, scale)) return compact&&compactPainted.has(element);
    // Warm only the next visible frame and its overlays, not every direction or
    // the entire casting sequence. This keeps loading spread over the animation.
    if(compact){
      const next=frames[index+1]||(animation.clip==='idle'?frames[0]:null);
      if(next){load(next[0]);const address=[next[0],next[6],next[7]].join(':');
        for(const [,overlay] of deathKnightOriginalLayers[gfx]?.[address]||[])load(overlay[0]);}
    }
    if (layers) element.style.zIndex = gfx === 12681 || /^wuhun-(auto|more)-/.test(frame[0]) ? '1' : '';
    if (layers&&!compact) layers.shadow.hidden = layers.light.hidden = layers.extras.hidden = true;
    const address = [file, sx, sy].join(':');
    if (layers && !file.startsWith('extra-poly-') && deathKnightOriginalLayers[gfx]) {
      const overlays=deathKnightOriginalLayers[gfx][address];
      if(compact&&!overlays){layers.shadow.hidden=layers.extras.hidden=true;}
      else paintComposite(layers, overlays, left, top, scale, gfx);
    } else if (layers && !file.startsWith('extra-poly-') && gfx === 3784) {
      for (const name of ['shadow', 'light']) {
        const layer = layers[name];
        const overlay = deathKnightLayers[name + '/' + address];
        if (overlay) paintSprite(layer, overlay, left + overlay[1], top + overlay[2], scale);
      }
    }
    return true;
  }
  return {
    draw, pose, equippedWeapon, warmWeapon, walkOffset, paintSprite, groundAnchor,
    releaseLuciferAtlases(){for(const file of luciferRecentlyUsed.keys())loaded.delete(file);luciferRecentlyUsed.clear();},
    preloadFrames(frames) { for (const frame of frames) load(frame[0]); },
    preload(gfx, heading, clips) { for (const clip of clips) for (const frame of get(gfx, heading, clip) || []) load(frame[0]); },
    has: gfx => !!monsterActionIndex[gfx],
    hasClip: (gfx, heading, clip, weapon) => !!get(gfx, heading, clip, weapon)?.length,
    actionDuration: (gfx, heading, clip, weapon) => duration(get(gfx, heading, clip, weapon))
  };
})();
