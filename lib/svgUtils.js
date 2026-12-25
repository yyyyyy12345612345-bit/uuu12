// تقسيم النصوص العربية بدقة متوافقة مع عرض الإطار (منع خروج النص خارج الشاشة)
export function wrapText(text, fontSize, maxWidth) {
  if (!text) return [];
  const hasHarakat = /[\u064B-\u065F]/.test(text);
  const ratio = hasHarakat ? 0.52 : 0.46;
  const charWidth = fontSize * ratio;
  const maxChars = Math.max(14, Math.floor((maxWidth * 0.94) / charWidth));
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars && current) {
      lines.push(current.trim());
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current.trim()) lines.push(current.trim());
  return lines;
}

export function escapeXml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function getAyahDecoration(verseId, style) {
  switch (style) {
    case "none": return String(verseId);
    case "bracket2": return `﴾ ${verseId} ﴿`;
    case "star": return `✧ ${verseId} ✧`;
    case "diamond": return `✥ ${verseId} ✥`;
    case "ornament": return `۞ ${verseId} ۞`;
    default: return `﴿ ${verseId} ﴾`;
  }
}

export function applyFilterToSVG(svg, filterName) {
  if (filterName === "none" || filterName === "original") return svg;
  const filterId = "cf";
  const flt = makeFilter(filterName, filterId);
  if (!flt) return svg;
  const defsEnd = svg.indexOf("</defs>");
  const svgEnd = svg.lastIndexOf("</svg>");
  if (defsEnd === -1 || svgEnd === -1) return svg;
  return svg.slice(0, defsEnd + 7) + flt + `<g filter="url(#${filterId})">` + svg.slice(defsEnd + 7, svgEnd) + `</g>` + svg.slice(svgEnd);
}

function makeFilter(name, id) {
  const bc = (bright, contrast) =>
    `<feComponentTransfer><feFuncR type="linear" slope="${(bright * contrast).toFixed(4)}" intercept="${(0.5 * bright * (1 - contrast)).toFixed(4)}"/><feFuncG type="linear" slope="${(bright * contrast).toFixed(4)}" intercept="${(0.5 * bright * (1 - contrast)).toFixed(4)}"/><feFuncB type="linear" slope="${(bright * contrast).toFixed(4)}" intercept="${(0.5 * bright * (1 - contrast)).toFixed(4)}"/></feComponentTransfer>`;
  const sat = (s) => { const a = (1 - s) / 3; return `<feColorMatrix type="matrix" values="${a + s} ${a} ${a} 0 0  ${a} ${a + s} ${a} 0 0  ${a} ${a} ${a + s} 0 0  0 0 0 1 0"/>`; };
  const sep = (s) => { const a = 1 - s; return `<feColorMatrix type="matrix" values="${a + s * 0.393} ${s * 0.769} ${s * 0.189} 0 0  ${s * 0.349} ${a + s * 0.686} ${s * 0.168} 0 0  ${s * 0.272} ${s * 0.534} ${a + s * 0.131} 0 0  0 0 0 1 0"/>`; };
  const gray = () => `<feColorMatrix type="matrix" values="0.333 0.333 0.333 0 0  0.333 0.333 0.333 0 0  0.333 0.333 0.333 0 0  0 0 0 1 0"/>`;
  const hue = (deg) => `<feColorMatrix type="hueRotate" values="${deg}"/>`;
  const bri = (b) => `<feComponentTransfer><feFuncR type="linear" slope="${b}"/><feFuncG type="linear" slope="${b}"/><feFuncB type="linear" slope="${b}"/></feComponentTransfer>`;
  const con = (c) => `<feComponentTransfer><feFuncR type="linear" slope="${c}" intercept="${0.5 * (1 - c)}"/><feFuncG type="linear" slope="${c}" intercept="${0.5 * (1 - c)}"/><feFuncB type="linear" slope="${c}" intercept="${0.5 * (1 - c)}"/></feComponentTransfer>`;

  const defs = {
    vintage: [sep(0.5), bc(0.8, 1.1)],
    cool: [sat(0.8), hue(20), bri(1.1)],
    warm: [sat(1.4), hue(-10), bri(1.1)],
    bw: [gray(), bc(0.9, 1.3)],
    dramatic: [con(1.5), bri(0.6), sat(1.3)],
    blur: [bri(0.7), `<feGaussianBlur stdDeviation="30"/>`],
    sepia: [sep(1), bc(1.2, 0.8)],
    midnight: [bri(0.5), con(1.3), sat(0.7), hue(20)],
    oceanic: [hue(170), bri(1.2), sat(1.3), con(1.1)],
    saturated: [sat(3), con(1.2)],
    cinematic: [con(1.4), sat(1.6), bri(0.85), sep(0.1)],
    golden: [bri(1.1), sat(1.3), sep(0.35), hue(-5)],
    teal_orange: [con(1.2), sat(1.1), sep(0.15), hue(5), bri(1.05)],
    noir: [gray(), con(1.5), bri(0.85)],
    dreamy: [bri(1.15), sat(0.7), con(0.9), sep(0.15)],
    neon: [sat(2.5), con(1.3), hue(300), bri(1.2)],
    pastel: [sat(0.5), bri(1.2), con(0.85), sep(0.2)],
    lut_autumn: [sep(0.6), sat(1.4), hue(-20), bri(1.0)],
    lut_forest: [sep(0.3), sat(1.2), hue(80), bri(0.9)],
    high_contrast: [con(2), bri(0.8), sat(1.5)],
    faded: [bri(1.1), con(0.7), sat(0.4), sep(0.3)],
    vignette: [bri(0.9), con(1.3), sat(1.1)],
    cross_process: [con(1.3), sat(0.7), sep(0.4), hue(20), bri(0.9)],
  };
  const parts = defs[name];
  if (!parts) return "";
  return `<filter id="${id}">${parts.join("")}</filter>`;
}

export function applyOverlayToSVG(svg, overlayName, width = 720, height = 1280) {
  if (overlayName === "none" || !overlayName) return svg;
  const w = Number(width) > 0 ? Number(width) : 720;
  const h = Number(height) > 0 ? Number(height) : 1280;
  const scale = Math.min(w / 720, h / 1280);
  const rScale = w > h ? Math.max(1, h / 1080) : Math.max(0.75, scale);
  let overlaySVG = "";
  switch (overlayName) {
    case "dust":
      overlaySVG = `<rect width="100%" height="100%" opacity="0.06" filter="url(#dustFilter)"><animate attributeName="opacity" values="0.03;0.07;0.03" dur="4s" repeatCount="indefinite"/></rect>`;
      break;
    case "rays":
      overlaySVG = `<rect width="100%" height="100%" fill="url(#raysGrad)" opacity="0.2"/>`;
      break;
    case "bokeh":
      overlaySVG = `<circle cx="${(w * 0.14).toFixed(1)}" cy="${(h * 0.16).toFixed(1)}" r="${(60 * rScale).toFixed(1)}" fill="rgba(255,255,255,0.05)"/><circle cx="${(w * 0.83).toFixed(1)}" cy="${(h * 0.31).toFixed(1)}" r="${(40 * rScale).toFixed(1)}" fill="rgba(255,255,255,0.04)"/><circle cx="${(w * 0.42).toFixed(1)}" cy="${(h * 0.70).toFixed(1)}" r="${(80 * rScale).toFixed(1)}" fill="rgba(255,255,255,0.03)"/><circle cx="${(w * 0.69).toFixed(1)}" cy="${(h * 0.86).toFixed(1)}" r="${(50 * rScale).toFixed(1)}" fill="rgba(255,255,255,0.04)"/>`;
      break;
    case "rain": {
      const dropCount = w > h ? 60 : 40;
      overlaySVG = `<g opacity="0.35">${Array.from({ length: dropCount }, () => {
        const x1 = Math.random() * w;
        const y1 = -20 + Math.random() * (h * 0.1);
        const slant = (w * 0.025) + Math.random() * (w * 0.02);
        const x2 = x1 - slant;
        const y2 = h + 20 + Math.random() * 180;
        return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(174,194,224,0.5)" stroke-width="1.5"/>`;
      }).join("")}</g>`;
      break;
    }
    case "snow": {
      const flakeCount = w > h ? 45 : 30;
      overlaySVG = `<g opacity="0.6">${Array.from({ length: flakeCount }, () => {
        const cx1 = Math.random() * w;
        const cx2 = Math.max(0, Math.min(w, cx1 + (Math.random() - 0.5) * (w * 0.12)));
        const cy = Math.random() * h;
        const dur = (5 + Math.random() * 8).toFixed(1);
        return `<circle cx="${cx1.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(1 + Math.random() * 3).toFixed(1)}" fill="white" opacity="${(0.3 + Math.random() * 0.5).toFixed(2)}"><animate attributeName="cy" values="-20;${h + 20}" dur="${dur}s" repeatCount="indefinite"/><animate attributeName="cx" values="${cx1.toFixed(1)};${cx2.toFixed(1)}" dur="${dur}s" repeatCount="indefinite"/></circle>`;
      }).join("")}</g>`;
      break;
    }
    case "fireflies": {
      const count = w > h ? 22 : 15;
      overlaySVG = `<g>${Array.from({ length: count }, () => `<circle cx="${(Math.random() * w).toFixed(1)}" cy="${(Math.random() * h).toFixed(1)}" r="${(1.5 + Math.random() * 2.5).toFixed(1)}" fill="#D4AF37" opacity="0.4"><animate attributeName="opacity" values="0.1;0.9;0.1" dur="${(2 + Math.random() * 3).toFixed(1)}s" repeatCount="indefinite"/></circle>`).join("")}</g>`;
      break;
    }
    case "smoke":
      overlaySVG = `<g opacity="0.12">${Array.from({ length: 6 }, () => `<circle cx="${(w * 0.14 + Math.random() * w * 0.72).toFixed(1)}" cy="${(h * 0.86 + Math.random() * h * 0.16).toFixed(1)}" r="${((100 + Math.random() * 150) * rScale).toFixed(1)}" fill="rgba(255,255,255,0.06)"><animate attributeName="cy" values="${(h * 0.86 + Math.random() * h * 0.08).toFixed(1)};-100" dur="${(10 + Math.random() * 15).toFixed(1)}s" repeatCount="indefinite"/><animate attributeName="r" values="${((50 + Math.random() * 50) * rScale).toFixed(1)};${((150 + Math.random() * 150) * rScale).toFixed(1)}" dur="${(10 + Math.random() * 15).toFixed(1)}s" repeatCount="indefinite"/></circle>`).join("")}</g>`;
      break;
    case "sparkle": {
      const count = w > h ? 18 : 12;
      const padX = Math.min(30, w * 0.04);
      const padY = Math.min(50, h * 0.04);
      overlaySVG = `<g>${Array.from({ length: count }, () => `<text x="${(Math.random() * (w - padX * 2) + padX).toFixed(1)}" y="${(Math.random() * (h - padY * 2) + padY).toFixed(1)}" font-size="${((10 + Math.random() * 14) * rScale).toFixed(1)}" fill="#FFD700" opacity="${(0.3 + Math.random() * 0.5).toFixed(2)}" text-anchor="middle">✦</text>`).join("")}</g>`;
      break;
    }
    case "film_grain":
      overlaySVG = `<rect width="100%" height="100%" opacity="0.08" fill="#888" filter="url(#grainFilter)" mix-blend-mode="overlay"/>`;
      break;
    case "light_leak":
      overlaySVG = `<rect width="100%" height="100%" fill="url(#leakGrad)" opacity="0.3" mix-blend-mode="screen"/>`;
      break;
    case "aurora":
      overlaySVG = `<rect width="100%" height="100%" fill="url(#auroraGrad)" opacity="0.3" mix-blend-mode="color-dodge"/>`;
      break;
  }
  if (!overlaySVG) return svg;
  let result = svg;
  if (overlayName === "film_grain") {
    result = result.replace("<defs>", `<defs><filter id="grainFilter"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" result="noise"/><feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.15 0" in="noise"/></filter>`);
  }
  if (overlayName === "light_leak") {
    result = result.replace("<defs>", `<defs><radialGradient id="leakGrad"><stop offset="0%" stop-color="rgba(255,99,71,0.4)"/><stop offset="40%" stop-color="rgba(255,165,0,0.2)"/><stop offset="100%" stop-color="transparent"/></radialGradient>`);
  }
  if (overlayName === "aurora") {
    result = result.replace("<defs>", `<defs><linearGradient id="auroraGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="rgba(0,255,136,0.3)"/><stop offset="50%" stop-color="rgba(0,136,255,0.3)"/><stop offset="100%" stop-color="rgba(200,0,255,0.3)"/></linearGradient>`);
  }
  if (overlayName === "dust") {
    result = result.replace("<defs>", `<defs><filter id="dustFilter"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="4"/><feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.4 0"/><feBlend mode="screen" in2="SourceGraphic"/></filter>`);
  }
  if (overlayName === "rays") {
    result = result.replace("<defs>", `<defs><linearGradient id="raysGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="rgba(255,255,255,0)"/><stop offset="30%" stop-color="rgba(255,255,255,0)"/><stop offset="50%" stop-color="rgba(255,255,255,0.03)"/><stop offset="70%" stop-color="rgba(255,255,255,0)"/><stop offset="100%" stop-color="rgba(255,255,255,0)"/></linearGradient>`);
  }
  return result.replace("</svg>", `${overlaySVG}</svg>`);
}
