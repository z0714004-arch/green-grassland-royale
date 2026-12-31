const STYLE_ELEMENT_ID = 'w10-hud-styles';

export const W10_STYLES_CSS = `
#w10-hud-root {
  position: fixed;
  inset: 0;
  pointer-events: none;
  font-family: 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif;
  color: #f8fafc;
  z-index: 20;
  overflow: hidden;
  --w10-cyan: #38bdf8;
  --w10-gold: #facc15;
  --w10-green: #22c55e;
  --w10-pink: #f472b6;
  --w10-red: #ef4444;
  --w10-purple: #a855f7;
  --w10-panel: rgba(15, 23, 42, 0.84);
  --w10-panel-strong: rgba(10, 16, 32, 0.94);
  --w10-border: rgba(255, 255, 255, 0.16);
}

#w10-hud-root.w10-photo-mode .w10-hud-hideable {
  opacity: 0 !important;
  pointer-events: none !important;
}

#w10-hud-root .w10-interactive {
  pointer-events: auto;
}

/* ===== Shared Fortnite-style skewed badges & buttons ===== */
.w10-skew-pill {
  background: var(--w10-panel);
  border: 1px solid var(--w10-border);
  border-radius: 10px;
  transform: skewX(-8deg);
  backdrop-filter: blur(8px);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
}

.w10-skew-pill > * {
  transform: skewX(8deg);
}

.w10-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 16px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(30, 41, 59, 0.9);
  color: #f8fafc;
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
  transition: transform 0.12s ease, background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}

.w10-btn:hover {
  transform: translateY(-1px);
  background: rgba(51, 65, 85, 0.95);
  border-color: rgba(255, 255, 255, 0.45);
}

.w10-btn:active {
  transform: translateY(0) scale(0.98);
}

.w10-btn-primary {
  background: linear-gradient(135deg, #facc15 0%, #f59e0b 100%);
  color: #0f172a;
  border-color: #fef08a;
  box-shadow: 0 4px 18px rgba(250, 204, 21, 0.38);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.w10-btn-primary:hover {
  background: linear-gradient(135deg, #fde047 0%, #fbbf24 100%);
  border-color: #ffffff;
}

.w10-btn-cyan {
  background: linear-gradient(135deg, #38bdf8 0%, #0284c7 100%);
  color: #ffffff;
  border-color: #7dd3fc;
}

.w10-btn-danger {
  background: linear-gradient(135deg, #ef4444 0%, #b91c1c 100%);
  color: #ffffff;
  border-color: #fca5a5;
}

/* ===== Top HUD Status Bar ===== */
.w10-top-center {
  position: fixed;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  z-index: 60;
}

.w10-tdm-bar {
  display: none;
  align-items: center;
  gap: 12px;
  padding: 6px 18px;
  background: var(--w10-panel);
  border: 1px solid var(--w10-border);
  border-radius: 999px;
  backdrop-filter: blur(8px);
  font-weight: 800;
  font-size: 14px;
}

.w10-tdm-bar.w10-visible {
  display: flex;
}

.w10-tdm-sheep {
  color: #38bdf8;
}

.w10-tdm-wolf {
  color: #fb7185;
}

.w10-airship-banner {
  display: none;
  padding: 8px 20px;
  background: linear-gradient(90deg, rgba(14, 165, 233, 0.9), rgba(99, 102, 241, 0.9));
  border: 2px solid #bae6fd;
  border-radius: 999px;
  font-weight: 900;
  font-size: 14px;
  letter-spacing: 0.6px;
  box-shadow: 0 6px 24px rgba(14, 165, 233, 0.45);
}

.w10-airship-banner.w10-visible {
  display: block;
}

.w10-toast-stack {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
}

.w10-toast {
  padding: 7px 18px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.3px;
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid rgba(56, 189, 248, 0.65);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.4);
  animation: w10-toast-in 0.22s ease-out;
}

.w10-toast[data-tone="success"] {
  border-color: #22c55e;
  color: #bbf7d0;
}

.w10-toast[data-tone="warn"] {
  border-color: #facc15;
  color: #fef08a;
}

.w10-toast[data-tone="danger"] {
  border-color: #ef4444;
  color: #fecaca;
}

@keyframes w10-toast-in {
  from { opacity: 0; transform: translateY(-8px) scale(0.95); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

/* ===== Top-Right Minimap & Match Stats ===== */
.w10-top-right {
  position: fixed;
  top: 14px;
  right: 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  z-index: 24;
}

.w10-minimap-frame {
  position: relative;
  width: 184px;
  height: 184px;
  border-radius: 14px;
  overflow: hidden;
  border: 2px solid rgba(255, 255, 255, 0.28);
  background: #0f172a;
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.48);
  pointer-events: auto;
  cursor: pointer;
}

.w10-minimap-canvas {
  width: 100%;
  height: 100%;
  display: block;
}

.w10-minimap-footer {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 3px 7px;
  background: linear-gradient(transparent, rgba(15, 23, 42, 0.88));
  font-size: 10px;
  font-weight: 700;
  display: flex;
  justify-content: space-between;
  color: #e2e8f0;
}

.w10-match-pills {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.w10-stat-pill {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 800;
}

.w10-stat-pill .w10-stat-val {
  color: #facc15;
  font-variant-numeric: tabular-nums;
}

.w10-storm-pill.w10-shrinking {
  border-color: rgba(168, 85, 247, 0.85);
  box-shadow: 0 0 14px rgba(168, 85, 247, 0.45);
}

.w10-killfeed {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  max-width: 310px;
}

.w10-killfeed-item {
  padding: 4px 10px;
  border-radius: 7px;
  background: rgba(15, 23, 42, 0.78);
  border-left: 3px solid #f59e0b;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.35);
}

.w10-killfeed-item .w10-kf-killer { color: #38bdf8; }
.w10-killfeed-item .w10-kf-weapon { color: #facc15; margin: 0 5px; font-size: 11px; }
.w10-killfeed-item .w10-kf-victim { color: #fda4af; }
.w10-killfeed-item .w10-kf-hs { color: #ef4444; margin-left: 4px; }

/* ===== Bottom-Left Health, Shield & Vehicle ===== */
.w10-bottom-left {
  position: fixed;
  left: 18px;
  bottom: 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 310px;
  z-index: 24;
}

.w10-status-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.w10-tag-badge {
  padding: 3px 9px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 800;
  background: rgba(15, 23, 42, 0.82);
  border: 1px solid var(--w10-border);
}

.w10-vehicle-pill {
  display: none;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.88);
  border: 1px solid #38bdf8;
  font-size: 13px;
  font-weight: 800;
}

.w10-vehicle-pill.w10-visible {
  display: flex;
}

.w10-vitals-card {
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--w10-panel);
  border: 1px solid var(--w10-border);
  backdrop-filter: blur(8px);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.w10-vitals-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  font-weight: 800;
}

.w10-bar-track {
  position: relative;
  height: 16px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid rgba(255, 255, 255, 0.14);
  overflow: hidden;
}

.w10-bar-trail {
  position: absolute;
  inset: 0 auto 0 0;
  background: rgba(250, 204, 21, 0.65);
  transition: width 0.45s ease-out;
}

.w10-bar-fill {
  position: absolute;
  inset: 0 auto 0 0;
  transition: width 0.12s ease-out;
}

.w10-bar-shield {
  background: linear-gradient(90deg, #0284c7, #38bdf8);
}

.w10-bar-hp {
  background: linear-gradient(90deg, #16a34a, #4ade80);
}

.w10-bar-hp.w10-low {
  background: linear-gradient(90deg, #dc2626, #f97316);
}

.w10-bar-label {
  position: relative;
  z-index: 2;
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 100%;
  padding: 0 8px;
  font-size: 11px;
  font-weight: 900;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
}

/* ===== Bottom-Right Materials, Build Bar & 6-Slot Hotbar ===== */
.w10-bottom-right {
  position: fixed;
  right: 18px;
  bottom: 18px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  z-index: 24;
}

.w10-materials-row {
  display: flex;
  gap: 8px;
}

.w10-mat-chip {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 8px;
  background: var(--w10-panel);
  border: 1px solid var(--w10-border);
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  transition: border-color 0.15s ease, transform 0.15s ease;
}

.w10-mat-chip.w10-active {
  border-color: #facc15;
  box-shadow: 0 0 12px rgba(250, 204, 21, 0.35);
}

.w10-build-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 10px;
  background: var(--w10-panel);
  border: 1px solid var(--w10-border);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.w10-build-row.w10-build-active {
  border-color: #38bdf8;
  box-shadow: 0 0 16px rgba(56, 189, 248, 0.45);
}

.w10-build-slot {
  width: 48px;
  height: 44px;
  border-radius: 7px;
  background: rgba(30, 41, 59, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.14);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 800;
}

.w10-build-slot.w10-selected {
  border-color: #38bdf8;
  background: rgba(14, 165, 233, 0.28);
}

.w10-build-hint {
  font-size: 10px;
  color: #94a3b8;
  padding: 0 4px;
  line-height: 1.35;
}

.w10-hotbar {
  display: flex;
  gap: 6px;
}

.w10-weapon-slot {
  position: relative;
  width: 72px;
  height: 70px;
  border-radius: 10px;
  background: var(--w10-panel);
  border: 2px solid rgba(148, 163, 184, 0.35);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 4px 4px 5px;
  transition: transform 0.12s ease, box-shadow 0.15s ease, border-color 0.15s ease;
}

.w10-weapon-slot.w10-active {
  transform: translateY(-5px) scale(1.04);
  box-shadow: 0 6px 20px rgba(250, 204, 21, 0.35);
}

.w10-slot-key {
  position: absolute;
  top: 3px;
  left: 5px;
  font-size: 10px;
  font-weight: 900;
  color: #cbd5e1;
}

.w10-slot-icon {
  font-size: 22px;
  margin-top: 6px;
  line-height: 1;
}

.w10-slot-name {
  font-size: 10px;
  font-weight: 800;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.w10-slot-ammo {
  font-size: 10px;
  font-weight: 700;
  color: #facc15;
}

/* ===== Center Crosshair, Hitmarker & Directional Damage Arc ===== */
.w10-reticle-layer {
  position: fixed;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  z-index: 23;
}

.w10-crosshair {
  position: absolute;
  left: 0;
  top: 0;
  --w10-spread: 8px;
}

.w10-ch-dot {
  position: absolute;
  width: 4px;
  height: 4px;
  margin: -2px 0 0 -2px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 0 4px rgba(0, 0, 0, 0.9);
}

.w10-ch-tick {
  position: absolute;
  background: rgba(255, 255, 255, 0.92);
  box-shadow: 0 0 3px rgba(0, 0, 0, 0.85);
}

.w10-ch-top { width: 2px; height: 9px; left: -1px; top: calc(-9px - var(--w10-spread)); }
.w10-ch-bottom { width: 2px; height: 9px; left: -1px; top: var(--w10-spread); }
.w10-ch-left { width: 9px; height: 2px; top: -1px; left: calc(-9px - var(--w10-spread)); }
.w10-ch-right { width: 9px; height: 2px; top: -1px; left: var(--w10-spread); }

.w10-crosshair.w10-build-mode .w10-ch-tick {
  background: #38bdf8;
}

.w10-hitmarker {
  position: absolute;
  left: -16px;
  top: -16px;
  width: 32px;
  height: 32px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.08s ease;
}

.w10-hitmarker.w10-active {
  opacity: 1;
}

.w10-hitmarker::before,
.w10-hitmarker::after {
  content: '';
  position: absolute;
  left: 15px;
  top: 2px;
  width: 2px;
  height: 28px;
  background: #ffffff;
  box-shadow: 0 0 6px rgba(0, 0, 0, 0.9);
}

.w10-hitmarker::before { transform: rotate(45deg); }
.w10-hitmarker::after { transform: rotate(-45deg); }

.w10-hitmarker.w10-headshot::before,
.w10-hitmarker.w10-headshot::after {
  background: #facc15;
  box-shadow: 0 0 12px #ef4444;
  width: 3px;
}

.w10-dmg-pop {
  position: absolute;
  left: 16px;
  top: -26px;
  font-size: 16px;
  font-weight: 900;
  color: #ffffff;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.9);
  opacity: 0;
  transition: opacity 0.12s ease, transform 0.2s ease;
}

.w10-dmg-pop.w10-active {
  opacity: 1;
  transform: translateY(-6px);
}

.w10-dmg-pop.w10-headshot {
  color: #facc15;
  font-size: 20px;
}

.w10-dmg-arc {
  position: absolute;
  left: -64px;
  top: -64px;
  width: 128px;
  height: 128px;
  border-radius: 50%;
  border: 6px solid transparent;
  border-top-color: rgba(239, 68, 68, 0.92);
  filter: drop-shadow(0 0 10px rgba(239, 68, 68, 0.8));
  opacity: 0;
  transition: opacity 0.15s ease;
}

.w10-dmg-arc.w10-active {
  opacity: 1;
}

/* ===== Main / Pause Menu Overlay ===== */
.w10-modal-backdrop {
  position: fixed;
  inset: 0;
  display: none;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at 50% 30%, rgba(14, 116, 144, 0.38), rgba(8, 13, 28, 0.88));
  backdrop-filter: blur(10px);
  z-index: 40;
  padding: 20px;
}

.w10-modal-backdrop.w10-open {
  display: flex;
}

.w10-menu-card {
  width: min(1040px, 96vw);
  max-height: 92vh;
  overflow-y: auto;
  background: var(--w10-panel-strong);
  border: 2px solid rgba(56, 189, 248, 0.45);
  border-radius: 18px;
  padding: 22px 26px;
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.65);
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.w10-menu-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  padding-bottom: 12px;
}

.w10-brand-title {
  font-size: 26px;
  font-weight: 900;
  letter-spacing: 0.8px;
  background: linear-gradient(90deg, #facc15, #4ade80, #38bdf8);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.w10-brand-sub {
  font-size: 12px;
  color: #94a3b8;
  font-weight: 700;
}

.w10-section-title {
  font-size: 13px;
  font-weight: 900;
  color: #38bdf8;
  text-transform: uppercase;
  letter-spacing: 0.7px;
  margin-bottom: 8px;
}

.w10-mode-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.w10-mode-card {
  padding: 12px 14px;
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.75);
  border: 2px solid rgba(255, 255, 255, 0.14);
  cursor: pointer;
  text-align: left;
  color: #f8fafc;
  transition: border-color 0.15s ease, transform 0.12s ease, background 0.15s ease;
}

.w10-mode-card:hover {
  transform: translateY(-2px);
  background: rgba(51, 65, 85, 0.85);
}

.w10-mode-card.w10-selected {
  border-color: #facc15;
  background: rgba(250, 204, 21, 0.14);
  box-shadow: 0 0 18px rgba(250, 204, 21, 0.22);
}

.w10-char-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(102px, 1fr));
  gap: 8px;
}

.w10-char-card {
  padding: 10px 8px;
  border-radius: 11px;
  background: rgba(30, 41, 59, 0.76);
  border: 2px solid rgba(255, 255, 255, 0.14);
  cursor: pointer;
  color: #f8fafc;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  transition: transform 0.12s ease, border-color 0.15s ease;
}

.w10-char-card:hover {
  transform: translateY(-2px);
}

.w10-char-card.w10-selected {
  border-color: #facc15;
  box-shadow: 0 0 16px rgba(250, 204, 21, 0.35);
  background: rgba(30, 41, 59, 0.96);
}

.w10-char-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
  font-size: 14px;
  color: #0f172a;
  border: 2px solid #ffffff;
}

.w10-faction-pill {
  font-size: 10px;
  font-weight: 800;
  padding: 1px 6px;
  border-radius: 999px;
}

.w10-faction-sheep { background: rgba(56, 189, 248, 0.25); color: #7dd3fc; }
.w10-faction-wolf { background: rgba(239, 68, 68, 0.25); color: #fca5a5; }

.w10-menu-bottom {
  display: grid;
  grid-template-columns: 1fr 1.2fr;
  gap: 14px;
}

.w10-settings-box,
.w10-controls-box {
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  padding: 12px 14px;
}

.w10-slider-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
  font-size: 12px;
  font-weight: 700;
}

.w10-slider-row input[type="range"] {
  flex: 1;
  accent-color: #38bdf8;
}

.w10-controls-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px 10px;
  font-size: 11px;
}

.w10-ctrl-key {
  color: #facc15;
  font-weight: 800;
  margin-right: 4px;
}

/* ===== Fullscreen Tactical Map ===== */
.w10-fullmap-card {
  width: min(720px, 92vw);
  background: var(--w10-panel-strong);
  border: 2px solid rgba(56, 189, 248, 0.55);
  border-radius: 18px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.7);
}

.w10-fullmap-canvas-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  max-height: 70vh;
  border-radius: 12px;
  overflow: hidden;
  border: 2px solid rgba(255, 255, 255, 0.22);
  cursor: crosshair;
  background: #0f172a;
}

.w10-fullmap-canvas {
  width: 100%;
  height: 100%;
  display: block;
}

/* ===== Sandbox Creative Toolbox Drawer (B-key) ===== */
.w10-sandbox-drawer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(440px, 94vw);
  background: var(--w10-panel-strong);
  border-left: 2px solid rgba(168, 85, 247, 0.65);
  box-shadow: -14px 0 44px rgba(0, 0, 0, 0.65);
  transform: translateX(104%);
  transition: transform 0.2s ease;
  z-index: 45;
  display: flex;
  flex-direction: column;
  pointer-events: none;
}

.w10-sandbox-drawer.w10-open {
  transform: translateX(0);
  pointer-events: auto;
}

.w10-drawer-header {
  padding: 14px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.14);
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: linear-gradient(90deg, rgba(168, 85, 247, 0.25), rgba(56, 189, 248, 0.15));
}

.w10-drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px 16px 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.w10-drawer-section {
  background: rgba(30, 41, 59, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  padding: 10px 12px;
}

.w10-pill-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.w10-mini-btn {
  padding: 5px 9px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(15, 23, 42, 0.85);
  color: #f8fafc;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}

.w10-mini-btn:hover {
  border-color: #38bdf8;
  background: rgba(30, 41, 59, 0.95);
}

.w10-mini-btn.w10-active {
  border-color: #facc15;
  background: rgba(250, 204, 21, 0.2);
  color: #fef08a;
}

.w10-toggle-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 10px;
}

.w10-toggle-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 9px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.15);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  color: #e2e8f0;
}

.w10-toggle-chip.w10-on {
  border-color: #22c55e;
  background: rgba(34, 197, 94, 0.2);
  color: #bbf7d0;
}

.w10-blueprint-textarea {
  width: 100%;
  min-height: 76px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(2, 6, 23, 0.9);
  color: #e2e8f0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  padding: 8px;
  resize: vertical;
  margin-top: 6px;
}

/* ===== Victory / Defeat Summary Overlay ===== */
.w10-match-end-card {
  width: min(520px, 92vw);
  background: var(--w10-panel-strong);
  border: 2px solid #facc15;
  border-radius: 20px;
  padding: 28px 24px;
  text-align: center;
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.72);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.w10-match-end-card.w10-defeat {
  border-color: #ef4444;
}

.w10-match-end-title {
  font-size: 30px;
  font-weight: 900;
  color: #facc15;
  text-shadow: 0 3px 16px rgba(250, 204, 21, 0.45);
}

.w10-match-end-card.w10-defeat .w10-match-end-title {
  color: #fb7185;
  text-shadow: 0 3px 16px rgba(239, 68, 68, 0.45);
}

.w10-summary-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.w10-summary-stat {
  background: rgba(30, 41, 59, 0.8);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 10px;
  padding: 10px 8px;
}

/* ===== Scoreboard Overlay (Tab) ===== */
.w10-scoreboard-card {
  width: min(640px, 92vw);
  max-height: 75vh;
  overflow-y: auto;
  background: var(--w10-panel-strong);
  border: 2px solid rgba(56, 189, 248, 0.5);
  border-radius: 16px;
  padding: 16px 18px;
}

.w10-score-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  margin-top: 10px;
}

.w10-score-table th,
.w10-score-table td {
  padding: 7px 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  text-align: left;
}

.w10-score-table th {
  color: #38bdf8;
  font-weight: 800;
}

/* ===== QA F3 Performance Monitor & F4 Photo Badge ===== */
.w10-qa-panel {
  position: fixed;
  top: 14px;
  left: 16px;
  width: 248px;
  padding: 10px 12px;
  border-radius: 11px;
  background: rgba(2, 6, 23, 0.86);
  border: 1px solid rgba(74, 222, 128, 0.55);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  line-height: 1.5;
  color: #bbf7d0;
  display: none;
  z-index: 50;
}

.w10-qa-panel.w10-open {
  display: block;
}

.w10-qa-sparkline {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 28px;
  margin: 6px 0;
  padding: 2px;
  background: rgba(15, 23, 42, 0.8);
  border-radius: 5px;
}

.w10-qa-bar {
  flex: 1;
  background: #4ade80;
  border-radius: 2px 2px 0 0;
  min-height: 2px;
}

.w10-photo-badge {
  position: fixed;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  padding: 5px 14px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.25);
  font-size: 11px;
  font-weight: 700;
  display: none;
  z-index: 55;
}

.w10-photo-badge.w10-open {
  display: block;
}
`;

export function injectW10Styles(): HTMLStyleElement {
  const existing = document.getElementById(STYLE_ELEMENT_ID);
  if (existing && existing.tagName === 'STYLE') {
    return existing as HTMLStyleElement;
  }
  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = W10_STYLES_CSS;
  document.head.appendChild(style);
  return style;
}

export function removeW10Styles(): void {
  const existing = document.getElementById(STYLE_ELEMENT_ID);
  existing?.remove();
}
