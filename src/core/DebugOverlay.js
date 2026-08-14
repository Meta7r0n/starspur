export class DebugOverlay {
  constructor(el) {
    this.el = el;
    this.visible = false;
    this.lines = [];
  }

  toggle() {
    this.visible = !this.visible;
    this.el.classList.toggle('hidden', !this.visible);
    return this.visible;
  }

  render(dataFn) {
    if (!this.visible) return;
    const data = dataFn();
    this.el.textContent = data.join('\n');
  }
}

export function formatVec3(v, digits = 2) {
  return `${v.x.toFixed(digits)}, ${v.y.toFixed(digits)}, ${v.z.toFixed(digits)}`;
}
