import { btn, e, link } from './ui.js';
export const directory = [
  ['ChatGPT', 'Координация', 'https://chatgpt.com/'],
  ['Codex', 'Разработка', 'https://chatgpt.com/codex'],
  ['Claude', 'Анализ', 'https://claude.ai/'],
  ['Cursor', 'Разработка', 'https://cursor.com/'],
  ['Manus', 'Проучване', 'https://manus.im/'],
  ['Gemini', 'Анализ', 'https://gemini.google.com/'],
  ['Higgsfield', 'Видео', 'https://higgsfield.ai/'],
  ['DeepSeek', 'Разработка', 'https://chat.deepseek.com/'],
  ['Grok', 'Проучване', 'https://grok.com/'],
];
export const catalog = (d) =>
  '<details><summary>Платформи · ръчен режим</summary>' +
  directory
    .map(
      ([name, role, url], i) =>
        `<div class="row">${link(url, name)} ${
          d.agents.some((x) =>
            x.title
              .toLowerCase()
              .split(/\s*\/\s*/)
              .includes(name.toLowerCase()),
          )
            ? 'В регистъра'
            : btn('preset:' + i, '+ ' + e(role))
        }</div>`,
    )
    .join('') +
  '</details>';
