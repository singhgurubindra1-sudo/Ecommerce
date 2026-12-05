// Winter sale dressing for the home banner: light falling snow, a snowbank, and one
// snowman per product holding up that piece's discount. Pure CSS animation, no canvas,
// so it adds almost nothing to the page's work. Remove the initWinter() call in main.js to switch it off.

const SNOWMAN = `
<svg viewBox="0 0 120 190" aria-hidden="true">
  <g stroke="#6b3f1d" stroke-width="4" stroke-linecap="round" fill="none">
    <path d="M40 112 24 2M28 40l-12 4M82 112 98 2M94 40l12 4"/>
  </g>
  <ellipse cx="60" cy="184" rx="44" ry="6" fill="rgba(15,42,61,.18)"/>
  <g fill="#fff" stroke="#cfe8f7" stroke-width="2">
    <circle cx="60" cy="146" r="38"/><circle cx="60" cy="98" r="27"/><circle cx="60" cy="58" r="21"/>
  </g>
  <path d="M27 160a38 38 0 0 0 66 0 44 44 0 0 1-66 0z" fill="#dff1fb"/>
  <rect x="38" y="72" width="44" height="10" rx="5" fill="var(--scarf, #dc1470)"/>
  <rect x="67" y="76" width="10" height="28" rx="3" fill="var(--scarf, #dc1470)"/>
  <path d="M39 44a21 21 0 0 1 42 0z" fill="var(--hat, #12b5a6)"/>
  <rect x="36" y="40" width="48" height="8" rx="4" fill="#fff"/>
  <circle cx="60" cy="22" r="6" fill="#fff"/>
  <g fill="#0f2a3d">
    <circle cx="53" cy="55" r="2.6"/><circle cx="67" cy="55" r="2.6"/>
    <circle cx="52" cy="66" r="1.3"/><circle cx="56" cy="68.5" r="1.3"/><circle cx="60" cy="69.5" r="1.3"/><circle cx="64" cy="68.5" r="1.3"/><circle cx="68" cy="66" r="1.3"/>
    <circle cx="60" cy="94" r="2.8"/><circle cx="60" cy="106" r="2.8"/><circle cx="60" cy="136" r="3"/><circle cx="60" cy="150" r="3"/>
  </g>
  <path d="M60 59l18 3-18 3z" fill="#ff8a3c"/>
</svg>`;

const SNOWBANK = `
<svg class="snowbank" viewBox="0 0 1440 110" preserveAspectRatio="none" aria-hidden="true">
  <path d="M0 48c160-40 300-34 470-8s300 26 470-4 330-30 500 6v68H0z" fill="#d8eefa"/>
  <path d="M0 70c180-34 340-22 520-2s330 14 500-10 280-12 420 12v40H0z" fill="#fff"/>
</svg>`;

const COLOURS = [['#dc1470', '#12b5a6'], ['#ff8a3c', '#0f2a3d'], ['#12b5a6', '#ffd23f']];

/** hero: the banner element. deals: [{ id, short, percent }]. onPick(id) opens a product. */
export function initWinter(hero, deals, onPick) {
  const layer = document.createElement('div');
  layer.className = 'winter';

  const rand = (a, b) => a + Math.random() * (b - a);
  const snow = document.createElement('div');
  snow.className = 'snow';
  snow.setAttribute('aria-hidden', 'true');
  const flakes = innerWidth < 700 ? 26 : 48;
  for (let i = 0; i < flakes; i++) {
    const f = document.createElement('span');
    f.className = 'flake';
    f.textContent = '❄❅❆•'[i % 4];
    const dur = rand(8, 18);
    f.style.cssText = `left:${rand(-3, 100).toFixed(1)}%;font-size:${rand(9, 26).toFixed(0)}px;opacity:${rand(.5, 1).toFixed(2)};--dx:${rand(-80, 80).toFixed(0)}px;animation-duration:${dur.toFixed(1)}s;animation-delay:-${rand(0, dur).toFixed(1)}s`;
    snow.append(f);
  }
  layer.append(snow);
  layer.insertAdjacentHTML('beforeend', SNOWBANK);

  const crew = document.createElement('div');
  crew.className = 'snowmen';
  deals.forEach((d, i) => {
    const b = document.createElement('button');
    b.className = 'snowman';
    b.style.setProperty('--scarf', COLOURS[i % 3][0]);
    b.style.setProperty('--hat', COLOURS[i % 3][1]);
    b.style.animationDelay = `${i * -1.3}s`;
    b.setAttribute('aria-label', `${d.percent}% off ${d.name}. View it`);
    b.innerHTML = `<span class="sign"><b>${d.percent}%</b><i>off</i><small></small></span>${SNOWMAN}`;
    b.querySelector('small').textContent = d.short;
    b.addEventListener('click', () => onPick(d.id));
    crew.append(b);
  });
  layer.append(crew);

  hero.querySelector('canvas').after(layer);
}
