// Translate interface controls only. Never replace typed text or stored values.
const dictionary = {
  Начало: 'Home',
  Проекти: 'Projects',
  Задачи: 'Tasks',
  Агенти: 'Agents',
  Още: 'More',
  Финанси: 'Finance',
  Файлове: 'Files',
  Календар: 'Calendar',
  Разговори: 'Channels',
  Съобщения: 'Messages',
  Отчети: 'Reports',
  Настройки: 'Settings',
  Дневник: 'History',
  Известия: 'Alerts',
  Архив: 'Archive',
  Търсене: 'Search',
  'Търсене…': 'Search…',
  Добави: 'Add',
  Днес: 'Today',
  Обнови: 'Refresh',
  'Активни проекти': 'Active projects',
  'Активни задачи': 'Active tasks',
  'За днес': 'Due today',
  Просрочени: 'Overdue',
  Блокирани: 'Blocked',
  Завършени: 'Completed',
  Задача: 'Task',
  Чат: 'Chat',
  План: 'Plan',
  'Следващи действия': 'Next actions',
  'Всички →': 'View all →',
  'Последни промени': 'Recent activity',
  'Последно добавени файлове': 'Recent files',
  'Няма налични данни': 'No data available',
  'Drive · провери достъпа': 'Drive · check access',
  'Агенти · ръчно. Няма текуща телеметрия за автоматизациите.':
    'Manual agents. No live automation data.',
  Проект: 'Project',
  Изпълнител: 'Assignee',
  Статус: 'Status',
  Приоритет: 'Priority',
  Списък: 'List',
  Канбан: 'Board',
  Дати: 'Dates',
  Шаблони: 'Templates',
  Шаблон: 'Template',
  Дублирай: 'Duplicate',
  'Копирай задание': 'Copy brief',
  'Копирай инструкции': 'Copy instructions',
  Архивирай: 'Archive',
  Възстанови: 'Restore',
  Редактирай: 'Edit',
  Запази: 'Save',
  Отказ: 'Cancel',
  Назад: 'Back',
  Резултат: 'Result',
  'Краен срок': 'Due date',
  Срок: 'Due date',
  Име: 'Name',
  Категория: 'Category',
  Описание: 'Description',
  'Критерии за приемане': 'Acceptance criteria',
  Коментари: 'Comments',
  'Подзадачи · по една на ред': 'Subtasks · one per line',
  Файл: 'File',
  Бележки: 'Notes',
  Да: 'Yes',
  Не: 'No',
  Блокери: 'Blockers',
  'Следващо действие': 'Next action',
  'Етапи и цели': 'Milestones',
  Роля: 'Role',
  Специализация: 'Specialty',
  Дата: 'Date',
  'Сума в EUR': 'Amount in EUR',
  Подновяване: 'Renewal',
  Вид: 'Type',
  'HTTPS връзка': 'HTTPS link',
  'Участници · ръчно': 'Members · manual',
  Приход: 'Income',
  Приходи: 'Income',
  Разход: 'Expense',
  Разходи: 'Expenses',
  Очаквани: 'Expected',
  Баланс: 'Balance',
  Цел: 'Goal',
  'Очаква се': 'Pending',
  Платено: 'Paid',
  Всички: 'All',
  'Експорт ICS': 'Export ICS',
  Ден: 'Day',
  Седмица: 'Week',
  Месец: 'Month',
  Изтегли: 'Download',
  Копирай: 'Copy',
  'Възстанови или импортирай': 'Restore or import',
  'Изтегли JSON': 'Download JSON',
  'Предишна версия': 'Previous revision',
  'Преглед на архив': 'Preview backup',
  Инсталирай: 'Install',
  Изход: 'Sign out',
  'Потвърди промените': 'Confirm changes',
  Преглед: 'Preview',
  'CSV · целият раздел': 'CSV · all records',
  Нова: 'New',
  'В работа': 'In progress',
  'За преглед': 'Review',
  'За корекция': 'Changes needed',
  Готова: 'Done',
  Отложена: 'Deferred',
  Блокирана: 'Blocked',
  Висок: 'High',
  Среден: 'Medium',
  Нисък: 'Low',
  'За актуализация': 'Needs update',
  Активен: 'Active',
  Пауза: 'Paused',
  Завършен: 'Completed',
  Ръчно: 'Manual',
  Неактивен: 'Inactive',
  'Създай общ канал': 'Create general channel',
  Отговор: 'Reply',
  'Публикувай в канала': 'Post to channel',
  'Напиши съобщение': 'Write a message',
  'Платформи · ръчен режим': 'Platforms · manual mode',
  'Със срок': 'Upcoming',
  'Очаквани плащания': 'Expected payments',
  'Провери Drive': 'Check Drive',
  'Без срок': 'No due date',
  'Вход в Google': 'Google sign-in',
  'Липсва OAuth конфигурация': 'OAuth setup required',
  'Преди запис се пази предходната версия. JSON съдържа лични данни. Пази го на сигурно място.':
    'The previous revision is saved before writing. Keep private JSON backups safe.',
  'В Chrome отвори менюто ⋮ → Добавяне към началния екран → Инсталиране. Достъпът до данните изисква интернет.':
    'In Chrome use ⋮ → Add to Home screen → Install. Data requires an internet connection.',
};
export function localize(root) {
  if (localStorage.getItem('aw-language') !== 'en') {
    document.documentElement.lang = 'bg';
    return;
  }
  document.documentElement.lang = 'en';
  const translate = (s) => (Object.hasOwn(dictionary, s) ? dictionary[s] : s);
  for (const el of root.querySelectorAll(
    'h1,h2,button:not(.item):not(.open),label,legend,option,summary,.tile small,.empty,.bar span,.panel>p,main>small,#view>p',
  )) {
    if (
      el.matches('option') &&
      el.value &&
      el.value !== el.textContent &&
      el.parentElement.matches(
        '[name=agent],[name=project],[name=file],[name=task],[data-filter=project],[data-filter=agent],[data-filter=category]',
      )
    )
      continue;
    if (el.matches('h1') && root.querySelector('[data-a=edit]')) continue;
    if (el.matches('.panel>p') && !root.querySelector('#version')) continue;
    for (const node of el.childNodes) {
      if (node.nodeType !== 3) continue;
      const t = node.data.trim();
      if (!t) continue;
      node.data = node.data.replace(t, () =>
        t
          .split(' · ')
          .map((x) => x.replace(/^(← |\+ )?(.*)$/, (_, p, v) => (p || '') + translate(v)))
          .join(' · '),
      );
    }
  }
  for (const el of root.querySelectorAll('[placeholder],[aria-label]'))
    for (const attr of ['placeholder', 'aria-label'])
      if (el.hasAttribute(attr)) el.setAttribute(attr, translate(el.getAttribute(attr)));
}
