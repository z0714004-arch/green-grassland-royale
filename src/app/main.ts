import '../style.css';
import { GameApp } from './GameApp';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const hudRoot = document.getElementById('hud-root');

if (!canvas || !hudRoot) {
  throw new Error('Missing #game-canvas or #hud-root in index.html');
}

const app = new GameApp(canvas, hudRoot);
app.start();
