// On a laptop the app is in a phone frame (src/Desk.tsx), so the opening screen belongs inside the
// frame, not around it. This is a file of its own because the server allows no inline scripts.
if (window.self === window.top && localStorage.getItem('koodu_wide') !== '1' &&
    matchMedia('(min-width: 700px) and (hover: hover) and (pointer: fine)').matches)
  document.getElementById('splash').remove()
