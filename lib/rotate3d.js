/* ============================================================================
   lib/rotate3d.js — turning things in 3D, shared by the 3D tools.
   Classic script; needs lib/brand.js first.

   Object space: x right, y up, z towards the viewer.
   Pure: CS.rotationMatrix, CS.rotate. UI: CS.rotationControl.
   ========================================================================= */
(function (CS) {
const SNAP_DEG = CS.SNAP_DEG = 15;
const rad = d => d * Math.PI / 180;

/* Spin about the shape's own axis, then tilt, then roll in the screen plane.
   Rows of the matrix are the screen's x, y and depth axes in object space. */
CS.rotationMatrix = ({ x, y, z }) => {
  const cx = Math.cos(rad(x)), sx = Math.sin(rad(x));
  const cy = Math.cos(rad(y)), sy = Math.sin(rad(y));
  const cz = Math.cos(rad(z)), sz = Math.sin(rad(z));
  const a = [cy, 0, sy], b = [sx * sy, cx, -sx * cy], depth = [-cx * sy, sx, cx * cy];
  return [a.map((v, i) => cz * v - sz * b[i]), a.map((v, i) => sz * v + cz * b[i]), depth];
};
CS.rotate = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);

const AXES = { x: 'rotX', y: 'rotY', z: 'rotZ' };
const snap = v => Math.round(v / SNAP_DEG) * SNAP_DEG;
const wrap = v => { const a = ((v + 180) % 360 + 360) % 360 - 180; return a === -180 && v > 0 ? 180 : a; };
/* Next stop from v: 1° away, or the neighbouring multiple of 15° with Shift. */
const stepAngle = (v, dir, shift) => !shift ? Math.round(v) + dir
  : dir > 0 ? Math.floor(v / SNAP_DEG + 1e-6) * SNAP_DEG + SNAP_DEG
            : Math.ceil(v / SNAP_DEG - 1e-6) * SNAP_DEG - SNAP_DEG;

/* Three angles are the only state; sliders, drags and keys all write them.
   The page supplies sliders #rotX #rotY #rotZ (readouts #rotXOut …) and a
   #resetRotation button.
   opts: { view      element to drag, and to focus for the arrow keys
           rotation  { x, y, z } in degrees; updated in place
           start     angles for the reset button
           dragRadius(rect)  on-screen radius in px that should follow the pointer
           isRoll?(target)   does a drag starting here roll instead of spin?
           onRoll?(active)   a roll drag started or ended
           onChange()        redraw }
   Returns { set(angles) }. Call set({}) once to show the first angles. */
CS.rotationControl = opts => {
  const { $ } = CS, { view, rotation, start, dragRadius, onChange } = opts;
  const isRoll = opts.isRoll || (() => false), onRoll = opts.onRoll || (() => {});

  function set(next) {
    Object.assign(rotation, next);
    for (const axis in AXES) {
      const v = +rotation[axis].toFixed(1), input = $(AXES[axis]);
      rotation[axis] = v;
      input.value = v;
      input.setAttribute('aria-valuetext', `${v} degrees`);
      CS.fillTrack(input);
      $(AXES[axis] + 'Out').innerHTML = `${v}&#176;`;
    }
    onChange();
  }

  /* Range inputs don't report Shift, so follow it from every event that does. */
  let shiftHeld = false, drag = null;
  function trackShift(held) {
    if (held === shiftHeld) return;
    shiftHeld = held;
    if (drag) applyDrag();
  }
  ['keydown', 'keyup', 'pointerdown', 'pointermove'].forEach(type =>
    window.addEventListener(type, e => trackShift(e.shiftKey), true));
  window.addEventListener('blur', () => trackShift(false));

  for (const axis in AXES) {
    const input = $(AXES[axis]);
    input.oninput = () => set({ [axis]: shiftHeld ? snap(+input.value) : Math.round(+input.value) });
    input.onkeydown = e => {
      const dir = { ArrowRight: 1, ArrowUp: 1, PageUp: 1, ArrowLeft: -1, ArrowDown: -1, PageDown: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      const v = stepAngle(rotation[axis], dir, e.shiftKey || e.key.startsWith('Page'));
      set({ [axis]: Math.max(-180, Math.min(180, v)) });
    };
  }

  /* Raw angles accumulate unsnapped, so holding or releasing Shift mid-drag never
     loses the pointer's position. */
  function applyDrag() {
    const next = {};
    drag.axes.forEach(a => { next[a] = wrap(shiftHeld ? snap(drag.raw[a]) : drag.raw[a]); });
    set(next);
  }
  function pointerAngle(e) {
    const r = view.getBoundingClientRect();
    return Math.atan2(r.top + r.height / 2 - e.clientY, e.clientX - r.left - r.width / 2) * 180 / Math.PI;
  }
  view.addEventListener('pointerdown', e => {
    if (e.button !== 0 || drag) return;
    const roll = isRoll(e.target);
    drag = {
      id: e.pointerId, roll, axes: roll ? ['z'] : ['x', 'y'],
      raw: { ...rotation },
      px: e.clientX, py: e.clientY, angle: pointerAngle(e),
      perPx: 180 / Math.PI / dragRadius(view.getBoundingClientRect()),  // the surface follows the pointer
      flip: Math.cos(rad(rotation.x)) < 0 ? -1 : 1                      // upside down, spin runs the other way
    };
    view.setPointerCapture(e.pointerId);
    view.classList.add('dragging');
    onRoll(roll);
  });
  view.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.roll) {
      const a = pointerAngle(e);
      drag.raw.z += wrap(a - drag.angle);
      drag.angle = a;
    } else {
      // Undo the roll, so dragging along the tilted axis still spins cleanly.
      const dx = e.clientX - drag.px, dy = e.clientY - drag.py;
      const c = Math.cos(rad(rotation.z)), s = Math.sin(rad(rotation.z));
      drag.raw.y += (dx * c - dy * s) * drag.perPx * drag.flip;
      drag.raw.x += (dx * s + dy * c) * drag.perPx;
      drag.px = e.clientX; drag.py = e.clientY;
    }
    applyDrag();
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    view.classList.remove('dragging');
    onRoll(false);
  }
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => view.addEventListener(t, endDrag));

  view.addEventListener('keydown', e => {
    const move = { ArrowRight: ['y', 1], ArrowLeft: ['y', -1], ArrowDown: ['x', 1], ArrowUp: ['x', -1] }[e.key];
    if (!move) return;
    e.preventDefault();
    set({ [move[0]]: wrap(stepAngle(rotation[move[0]], move[1], e.shiftKey)) });
  });
  $('resetRotation').onclick = () => set({ ...start });
  return { set };
};
})(window.CS = window.CS || {});
