// Bulle « Arès – Normes » : petit chat flottant sur toutes les pages du Calculator.
// Elle n'apparaît que si l'assistant est configuré et autorisé (/api/normes/status), jamais dans une iframe
// (un outil intégré au hub hérite de la bulle du hub) ni sur la page Normes, qui a déjà l'assistant en grand.
import {mountNormesChat, loadAresStyles} from './normes-chat.mjs';

const t = value => (typeof window.siteText === 'function' ? window.siteText(value) : value);

async function start() {
  if (window.top !== window || document.querySelector('.ares-bubble-button')) return;
  let status;
  try {
    const response = await fetch('/api/normes/status', {credentials: 'same-origin'});
    if (!response.ok) return;
    status = await response.json();
  } catch {
    return; // site statique sans backend : pas de bulle
  }
  if (!status.enabled || !status.allowed) return;
  loadAresStyles();

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ares-bubble-button';
  button.setAttribute('aria-expanded', 'false');
  button.innerHTML = '<span aria-hidden="true">💬</span><span>' + t('Normes') + '</span>';
  button.title = t('Question sur les normes à Arès');

  const panel = document.createElement('section');
  panel.className = 'ares-bubble-panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Arès – Normes');
  panel.innerHTML = '<div class="ares-bubble-top"><strong>Arès – Normes</strong><button type="button" aria-label="' + t('Fermer') + '">×</button></div><div class="ares-bubble-body"></div>';
  document.body.append(button, panel);

  const body = panel.querySelector('.ares-bubble-body');
  let mounted = false;
  const open = state => {
    panel.hidden = !state;
    button.setAttribute('aria-expanded', String(state));
    if (state && !mounted) { mounted = true; mountNormesChat(body, t); }
    if (state) setTimeout(() => panel.querySelector('textarea')?.focus(), 50);
  };
  button.onclick = () => open(panel.hidden);
  panel.querySelector('.ares-bubble-top button').onclick = () => open(false);
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) open(false); });

  // Page Normes du hub : l'assistant y est déjà en grand.
  const sync = () => {
    const onNormes = location.hash.slice(1).split('/')[0] === 'normes';
    button.hidden = onNormes;
    if (onNormes) open(false);
  };
  window.addEventListener('hashchange', sync);
  sync();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
