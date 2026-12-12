import { btn, e, link, stamp, empty } from './ui.js';
export function conversation(d, c, reply) {
  const rows = d.messages.filter((m) => m.channel === c.id);
  const participant = d.agents.filter((a) => c.members?.split(',').includes(a.id));
  const parent = rows.find((x) => x.id === reply);
  const messages = rows
    .map((x) => {
      const quoted = rows.find((m) => m.id === x.reply);
      return `<article class="panel"><small>${x.author === 'owner' ? 'Собственик' : e(d.agents.find((a) => a.id === x.author)?.title || 'Външен източник')} · ${stamp(x.created)}</small>${quoted ? '<blockquote>' + e(quoted.notes) + '</blockquote>' : ''}<p>${e(x.notes).replace(/@([\wа-яА-Я-]+)/gu, '<mark>@$1</mark>')}</p>${link(x.url)}<div class="row">${btn('reply:' + x.id, 'Отговор')}${btn('convert:' + x.id, '+ Задача')}</div></article>`;
    })
    .join('');
  return `<p>Ръчен канал · без външна доставка</p><div class="row">${participant.map((a) => btn('mention:' + a.id, '@' + e(a.title))).join('')}</div>${messages || empty}<form id="send">${parent ? '<blockquote>' + e(parent.notes) + btn('reply:', '×') + '</blockquote>' : ''}<textarea required maxlength="1600" name="notes" placeholder="Напиши съобщение"></textarea><input type="url" name="url" placeholder="Файл · HTTPS"><button type="submit" class="primary">Публикувай в канала</button></form>`;
}
