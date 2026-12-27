export type WasmDrawCmd =
  | { op: 'clear'; fill: string }
  | { op: 'rect'; x: number; y: number; w: number; h: number; fill: string; alpha?: number }
  | {
      op: 'stroke_rect';
      x: number;
      y: number;
      w: number;
      h: number;
      stroke: string;
      line_w?: number;
      dash?: number[];
      alpha?: number;
    }
  | {
      op: 'round_rect';
      x: number;
      y: number;
      w: number;
      h: number;
      r: number;
      fill?: string;
      stroke?: string;
      line_w?: number;
      alpha?: number;
    }
  | {
      op: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stroke: string;
      line_w?: number;
      dash?: number[];
      alpha?: number;
    }
  | {
      op: 'polyline';
      pts: Array<[number, number]>;
      stroke?: string;
      line_w?: number;
      close?: boolean;
      fill?: string;
      dash?: number[];
      alpha?: number;
    }
  | {
      op: 'circle';
      x: number;
      y: number;
      r: number;
      fill?: string;
      stroke?: string;
      line_w?: number;
      alpha?: number;
    }
  | {
      op: 'arc';
      x: number;
      y: number;
      r: number;
      start: number;
      end: number;
      stroke?: string;
      line_w?: number;
      fill?: string;
      alpha?: number;
    }
  | {
      op: 'ellipse';
      x: number;
      y: number;
      rx: number;
      ry: number;
      rot?: number;
      fill?: string;
      stroke?: string;
      line_w?: number;
      alpha?: number;
    }
  | {
      op: 'arrow';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      line_w?: number;
      dashed?: boolean;
      label?: string;
      alpha?: number;
    }
  | {
      op: 'text';
      x: number;
      y: number;
      text: string;
      fill: string;
      font?: string;
      align?: CanvasTextAlign;
      baseline?: CanvasTextBaseline;
      alpha?: number;
    }
  | {
      op: 'linear_grad_poly';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stops: Array<[number, string]>;
      pts: Array<[number, number]>;
      alpha?: number;
    }
  | {
      op: 'radial_grad_circle';
      x0: number;
      y0: number;
      r0: number;
      x1: number;
      y1: number;
      r1: number;
      stops: Array<[number, string]>;
      x: number;
      y: number;
      r: number;
      alpha?: number;
    };

export interface WasmScene2D<THud = Record<string, unknown>> {
  width: number;
  height: number;
  cmds: WasmDrawCmd[];
  hud?: THud;
}

function drawRoundedPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderWasmScene2D<THud = Record<string, unknown>>(
  ctx: CanvasRenderingContext2D,
  sceneOrJson: string | WasmScene2D<THud>,
  viewportWidth?: number,
  viewportHeight?: number
): WasmScene2D<THud> | null {
  const scene: WasmScene2D<THud> | null =
    typeof sceneOrJson === 'string'
      ? (JSON.parse(sceneOrJson) as WasmScene2D<THud>)
      : sceneOrJson;
  if (!scene || !Array.isArray(scene.cmds)) return null;

  const targetW = viewportWidth && viewportWidth > 0 ? viewportWidth : scene.width || 640;
  const targetH = viewportHeight && viewportHeight > 0 ? viewportHeight : scene.height || 360;
  const sx = scene.width > 0 ? targetW / scene.width : 1;
  const sy = scene.height > 0 ? targetH / scene.height : 1;

  ctx.save();
  if (Math.abs(sx - 1) > 1e-3 || Math.abs(sy - 1) > 1e-3) {
    ctx.scale(sx, sy);
  }

  for (const cmd of scene.cmds) {
    ctx.save();
    if ('alpha' in cmd && typeof cmd.alpha === 'number' && Number.isFinite(cmd.alpha)) {
      ctx.globalAlpha = Math.max(0, Math.min(1, cmd.alpha));
    }

    switch (cmd.op) {
      case 'clear': {
        ctx.fillStyle = cmd.fill;
        ctx.fillRect(0, 0, scene.width || targetW, scene.height || targetH);
        break;
      }
      case 'rect': {
        ctx.fillStyle = cmd.fill;
        ctx.fillRect(cmd.x, cmd.y, cmd.w, cmd.h);
        break;
      }
      case 'stroke_rect': {
        ctx.strokeStyle = cmd.stroke;
        ctx.lineWidth = cmd.line_w ?? 1.5;
        if (cmd.dash && cmd.dash.length > 0) ctx.setLineDash(cmd.dash);
        ctx.strokeRect(cmd.x, cmd.y, cmd.w, cmd.h);
        break;
      }
      case 'round_rect': {
        drawRoundedPath(ctx, cmd.x, cmd.y, cmd.w, cmd.h, cmd.r);
        if (cmd.fill) {
          ctx.fillStyle = cmd.fill;
          ctx.fill();
        }
        if (cmd.stroke) {
          ctx.strokeStyle = cmd.stroke;
          ctx.lineWidth = cmd.line_w ?? 1.5;
          ctx.stroke();
        }
        break;
      }
      case 'line': {
        ctx.strokeStyle = cmd.stroke;
        ctx.lineWidth = cmd.line_w ?? 1.5;
        if (cmd.dash && cmd.dash.length > 0) ctx.setLineDash(cmd.dash);
        ctx.beginPath();
        ctx.moveTo(cmd.x1, cmd.y1);
        ctx.lineTo(cmd.x2, cmd.y2);
        ctx.stroke();
        break;
      }
      case 'polyline': {
        if (cmd.pts.length >= 2) {
          if (cmd.dash && cmd.dash.length > 0) ctx.setLineDash(cmd.dash);
          ctx.beginPath();
          ctx.moveTo(cmd.pts[0][0], cmd.pts[0][1]);
          for (let i = 1; i < cmd.pts.length; i += 1) {
            ctx.lineTo(cmd.pts[i][0], cmd.pts[i][1]);
          }
          if (cmd.close) ctx.closePath();
          if (cmd.fill) {
            ctx.fillStyle = cmd.fill;
            ctx.fill();
          }
          if (cmd.stroke) {
            ctx.strokeStyle = cmd.stroke;
            ctx.lineWidth = cmd.line_w ?? 1.8;
            ctx.stroke();
          }
        }
        break;
      }
      case 'circle': {
        ctx.beginPath();
        ctx.arc(cmd.x, cmd.y, Math.max(0.1, cmd.r), 0, Math.PI * 2);
        if (cmd.fill) {
          ctx.fillStyle = cmd.fill;
          ctx.fill();
        }
        if (cmd.stroke) {
          ctx.strokeStyle = cmd.stroke;
          ctx.lineWidth = cmd.line_w ?? 1.5;
          ctx.stroke();
        }
        break;
      }
      case 'arc': {
        ctx.beginPath();
        ctx.arc(cmd.x, cmd.y, Math.max(0.1, cmd.r), cmd.start, cmd.end);
        if (cmd.fill) {
          ctx.fillStyle = cmd.fill;
          ctx.fill();
        }
        if (cmd.stroke) {
          ctx.strokeStyle = cmd.stroke;
          ctx.lineWidth = cmd.line_w ?? 1.5;
          ctx.stroke();
        }
        break;
      }
      case 'ellipse': {
        ctx.beginPath();
        ctx.ellipse(
          cmd.x,
          cmd.y,
          Math.max(0.1, cmd.rx),
          Math.max(0.1, cmd.ry),
          cmd.rot ?? 0,
          0,
          Math.PI * 2
        );
        if (cmd.fill) {
          ctx.fillStyle = cmd.fill;
          ctx.fill();
        }
        if (cmd.stroke) {
          ctx.strokeStyle = cmd.stroke;
          ctx.lineWidth = cmd.line_w ?? 1.5;
          ctx.stroke();
        }
        break;
      }
      case 'arrow': {
        const dx = cmd.x2 - cmd.x1;
        const dy = cmd.y2 - cmd.y1;
        const len = Math.hypot(dx, dy);
        if (len >= 1.5) {
          const ang = Math.atan2(dy, dx);
          const head = Math.min(11, Math.max(6, len * 0.2));
          ctx.strokeStyle = cmd.color;
          ctx.fillStyle = cmd.color;
          ctx.lineWidth = cmd.line_w ?? 2.2;
          if (cmd.dashed) ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(cmd.x1, cmd.y1);
          ctx.lineTo(cmd.x2 - Math.cos(ang) * head * 0.6, cmd.y2 - Math.sin(ang) * head * 0.6);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(cmd.x2, cmd.y2);
          ctx.lineTo(cmd.x2 - head * Math.cos(ang - 0.42), cmd.y2 - head * Math.sin(ang - 0.42));
          ctx.lineTo(cmd.x2 - head * Math.cos(ang + 0.42), cmd.y2 - head * Math.sin(ang + 0.42));
          ctx.closePath();
          ctx.fill();
          if (cmd.label) {
            ctx.font = 'bold 11px ui-monospace, SFMono-Regular, monospace';
            ctx.fillText(cmd.label, cmd.x2 + 5, cmd.y2 - 3);
          }
        }
        break;
      }
      case 'text': {
        ctx.fillStyle = cmd.fill;
        ctx.font = cmd.font ?? '600 12px Inter, system-ui, sans-serif';
        if (cmd.align) ctx.textAlign = cmd.align;
        if (cmd.baseline) ctx.textBaseline = cmd.baseline;
        ctx.fillText(cmd.text, cmd.x, cmd.y);
        break;
      }
      case 'linear_grad_poly': {
        if (cmd.pts.length >= 3) {
          const grad = ctx.createLinearGradient(cmd.x1, cmd.y1, cmd.x2, cmd.y2);
          for (const [offset, color] of cmd.stops) {
            grad.addColorStop(Math.max(0, Math.min(1, offset)), color);
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(cmd.pts[0][0], cmd.pts[0][1]);
          for (let i = 1; i < cmd.pts.length; i += 1) {
            ctx.lineTo(cmd.pts[i][0], cmd.pts[i][1]);
          }
          ctx.closePath();
          ctx.fill();
        }
        break;
      }
      case 'radial_grad_circle': {
        const grad = ctx.createRadialGradient(
          cmd.x0,
          cmd.y0,
          Math.max(0, cmd.r0),
          cmd.x1,
          cmd.y1,
          Math.max(0.1, cmd.r1)
        );
        for (const [offset, color] of cmd.stops) {
          grad.addColorStop(Math.max(0, Math.min(1, offset)), color);
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cmd.x, cmd.y, Math.max(0.1, cmd.r), 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }
    ctx.restore();
  }

  ctx.restore();
  return scene;
}
