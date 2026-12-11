import {
  formatNumberCompact,
  getUserIdCardTheme,
  type RankIdCardData,
} from '@globalqa/shared';

function traceOuterShield(ctx: CanvasRenderingContext2D, s: number) {
  ctx.beginPath();
  ctx.moveTo(160 * s, 26 * s);
  ctx.lineTo(192 * s, 44 * s);
  ctx.lineTo(256 * s, 50 * s);
  ctx.lineTo(294 * s, 72 * s);
  ctx.lineTo(280 * s, 108 * s);
  ctx.lineTo(298 * s, 134 * s);
  ctx.lineTo(276 * s, 174 * s);
  ctx.lineTo(266 * s, 294 * s);
  ctx.lineTo(222 * s, 354 * s);
  ctx.lineTo(160 * s, 392 * s);
  ctx.lineTo(98 * s, 354 * s);
  ctx.lineTo(54 * s, 294 * s);
  ctx.lineTo(44 * s, 174 * s);
  ctx.lineTo(22 * s, 134 * s);
  ctx.lineTo(40 * s, 108 * s);
  ctx.lineTo(26 * s, 72 * s);
  ctx.lineTo(64 * s, 50 * s);
  ctx.lineTo(128 * s, 44 * s);
  ctx.closePath();
}

function traceInnerShield(ctx: CanvasRenderingContext2D, s: number) {
  ctx.beginPath();
  ctx.moveTo(160 * s, 42 * s);
  ctx.lineTo(254 * s, 60 * s);
  ctx.lineTo(274 * s, 84 * s);
  ctx.lineTo(262 * s, 286 * s);
  ctx.lineTo(214 * s, 344 * s);
  ctx.lineTo(160 * s, 376 * s);
  ctx.lineTo(106 * s, 344 * s);
  ctx.lineTo(58 * s, 286 * s);
  ctx.lineTo(46 * s, 84 * s);
  ctx.lineTo(66 * s, 60 * s);
  ctx.closePath();
}

async function loadAvatarForCanvas(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null;
  try {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load error'));
      img.src = url;
    });
    return img;
  } catch {
    return null;
  }
}

export async function downloadRankIdCardPng(card: RankIdCardData): Promise<void> {
  const theme = getUserIdCardTheme(card.rankLevel, card.equippedCardSkin);
  const scale = 2;
  const width = 320 * scale;
  const height = 410 * scale;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is not available.');
  }

  // Deep dark backdrop
  ctx.fillStyle = '#070a12';
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(
    160 * scale,
    185 * scale,
    24 * scale,
    160 * scale,
    185 * scale,
    190 * scale
  );
  glow.addColorStop(0, theme.glowColor);
  glow.addColorStop(1, 'rgba(7, 10, 18, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Outer wing bezel
  const bezelGrad = ctx.createLinearGradient(20 * scale, 20 * scale, 300 * scale, 390 * scale);
  bezelGrad.addColorStop(0, theme.frameHighlight);
  bezelGrad.addColorStop(0.35, theme.framePrimary);
  bezelGrad.addColorStop(0.7, theme.frameSecondary);
  bezelGrad.addColorStop(1, theme.frameHighlight);

  ctx.save();
  traceOuterShield(ctx, scale);
  ctx.fillStyle = bezelGrad;
  ctx.shadowColor = theme.framePrimary;
  ctx.shadowBlur = 24;
  ctx.fill();
  ctx.restore();

  // Inner surface fill
  const innerGrad = ctx.createLinearGradient(0, 42 * scale, 0, 380 * scale);
  innerGrad.addColorStop(0, theme.surfaceTop);
  innerGrad.addColorStop(1, theme.surfaceBottom);

  ctx.save();
  traceInnerShield(ctx, scale);
  ctx.fillStyle = innerGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = theme.frameHighlight;
  ctx.stroke();
  ctx.clip();

  // Avatar or monogram inside upper right/center portrait zone
  const avatarImg = await loadAvatarForCanvas(card.avatarUrl);
  if (avatarImg) {
    const px = 104 * scale;
    const py = 54 * scale;
    const pw = 154 * scale;
    const ph = 174 * scale;
    const imgRatio = avatarImg.naturalWidth / Math.max(1, avatarImg.naturalHeight);
    const boxRatio = pw / ph;
    let sx = 0;
    let sy = 0;
    let sw = avatarImg.naturalWidth;
    let sh = avatarImg.naturalHeight;
    if (imgRatio > boxRatio) {
      sw = sh * boxRatio;
      sx = (avatarImg.naturalWidth - sw) / 2;
    } else {
      sh = sw / boxRatio;
      sy = (avatarImg.naturalHeight - sh) / 4;
    }
    ctx.drawImage(avatarImg, sx, sy, sw, sh, px, py, pw, ph);
  } else {
    const initials =
      card.displayName
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p.charAt(0).toUpperCase())
        .join('') || 'QA';
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.arc(184 * scale, 138 * scale, 58 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.framePrimary;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = theme.frameHighlight;
    ctx.font = `900 ${42 * scale}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, 184 * scale, 140 * scale);
  }

  // Bottom vignette before nameplate
  const vig = ctx.createLinearGradient(0, 155 * scale, 0, 232 * scale);
  vig.addColorStop(0, 'rgba(7, 10, 18, 0)');
  vig.addColorStop(1, theme.surfaceBottom);
  ctx.fillStyle = vig;
  ctx.fillRect(40 * scale, 155 * scale, 240 * scale, 80 * scale);
  ctx.restore();

  // Power Rating (left side)
  ctx.save();
  ctx.fillStyle = theme.frameHighlight;
  ctx.font = `900 ${32 * scale}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(formatNumberCompact(card.reputationPoints), 82 * scale, 110 * scale);

  ctx.fillStyle = theme.framePrimary;
  ctx.font = `800 ${10 * scale}px system-ui, -apple-system, sans-serif`;
  ctx.fillText('REP PTS', 82 * scale, 128 * scale);

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `700 ${9 * scale}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(theme.code, 82 * scale, 145 * scale);
  ctx.restore();

  // Nameplate ribbon
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(32 * scale, 226 * scale);
  ctx.lineTo(288 * scale, 226 * scale);
  ctx.lineTo(274 * scale, 292 * scale);
  ctx.lineTo(46 * scale, 292 * scale);
  ctx.closePath();
  ctx.fillStyle = theme.nameplateBg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = theme.framePrimary;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = theme.framePrimary;
  ctx.font = `800 ${9.5 * scale}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(theme.editionTitle, 160 * scale, 243 * scale);

  ctx.fillStyle = '#ffffff';
  const nameUpper = card.displayName.toUpperCase().slice(0, 20);
  ctx.font = `900 ${18 * scale}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(nameUpper, 160 * scale, 265 * scale);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 ${10.5 * scale}px system-ui, -apple-system, sans-serif`;
  const sub = card.country ? `@${card.username} • ${card.country}` : `@${card.username}`;
  ctx.fillText(sub.slice(0, 32), 160 * scale, 282 * scale);
  ctx.restore();

  // Bottom stats + Serial
  ctx.save();
  ctx.textAlign = 'center';
  const stats = [
    { label: 'ANSWERS', val: String(card.answersCount), x: 102 * scale },
    { label: 'BEST ANS', val: String(card.bestAnswersCount), x: 160 * scale },
    {
      label: card.memberSinceYear ? 'SINCE' : 'HELPFUL',
      val: card.memberSinceYear ?? String(card.helpfulCount ?? 0),
      x: 218 * scale,
    },
  ];
  for (const st of stats) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${15 * scale}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(st.val, st.x, 320 * scale);
    ctx.fillStyle = theme.framePrimary;
    ctx.font = `700 ${8 * scale}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(st.label, st.x, 333 * scale);
  }

  ctx.fillStyle = theme.frameHighlight;
  ctx.font = `700 ${9.5 * scale}px ui-monospace, SFMono-Regular, monospace`;
  ctx.fillText(card.serialId, 160 * scale, 358 * scale);
  ctx.restore();

  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${card.username}-${theme.code.toLowerCase()}-globalqa-id.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
